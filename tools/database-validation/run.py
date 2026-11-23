"""Disposable PostgreSQL validation; never reads remote connection settings."""
import concurrent.futures, os, pathlib, re, subprocess, tempfile
ROOT = pathlib.Path(__file__).resolve().parents[2]
BIN = pathlib.Path(os.environ.get('MAC_PG_BIN', '/opt/homebrew/opt/postgresql@17/bin'))
base = pathlib.Path(tempfile.mkdtemp(prefix='mac-certification-pg-', dir='/private/tmp'))
(base/'socket').mkdir(mode=0o700)
env = {k:v for k,v in os.environ.items() if not k.startswith('PG')}
env.update(PGHOST=str(base/'socket'), PGPORT='55492', PGUSER=os.environ['USER'], PGDATABASE='postgres')
def call(exe, *args, text=None):
    result = subprocess.run([str(BIN/exe), *args], input=text, text=True, env=env, capture_output=True)
    if result.returncode: raise RuntimeError(result.stderr + result.stdout)
    return result.stdout

def sql(text): return call('psql', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', text=text)
started=False
try:
    call('initdb', '-D', str(base/'data'), '--no-locale', '-E', 'UTF8', '--auth-local=trust')
    call('pg_ctl', '-D', str(base/'data'), '-l', str(base/'server.log'), '-o', f"-k {base/'socket'} -p 55492 -c listen_addresses=''", '-w', 'start'); started=True
    sql((ROOT/'tools/database-validation/bootstrap.sql').read_text())
    for path in sorted((ROOT/'supabase/migrations').glob('*.sql')):
        sql(path.read_text()); print('PASS migration',path.name,flush=True)
    for path in sorted((ROOT/'supabase/tests/database').glob('*.test.sql')):
        result=sql(path.read_text()); (base/(path.name+'.tap')).write_text(result)
        plan=re.search(r'^1\.\.(\d+)$',result,re.M)
        passed=len(re.findall(r'^ok \d+\b',result,re.M))
        if not plan or passed!=int(plan[1]) or re.search(r'^not ok\b',result,re.M): raise RuntimeError(result)
        print('PASS pgTAP',path.name,passed,'assertions',flush=True)
    fixture="""
INSERT INTO auth.users(id,email) VALUES ('40000000-0000-0000-0000-000000000001','concurrent@example.invalid');
INSERT INTO public.profiles(id,first_name,last_name,education_work_status) VALUES ('40000000-0000-0000-0000-000000000001','Concurrent','Fixture','not_specified');
INSERT INTO public.learner_course_state(user_id,course_id) VALUES ('40000000-0000-0000-0000-000000000001','d31e2a90-b648-4c77-9a3b-04d8e6f12001');
INSERT INTO public.learner_lesson_state(user_id,course_id,lesson_id,completed,completed_at,completion_source)
SELECT '40000000-0000-0000-0000-000000000001',course_id,lesson_id,true,now(),'player' FROM public.course_lessons;
INSERT INTO public.learner_assessment_attempts(user_id,course_id,assessment_kind,unit_number,attempt_number,status,question_ids,option_order,answers,score,question_count,passing_score,passed,submitted_at)
SELECT '40000000-0000-0000-0000-000000000001','d31e2a90-b648-4c77-9a3b-04d8e6f12001','unit',n,1,'submitted',ARRAY['q1','q2','q3','q4','q5','q6','q7','q8'],'{}','{}',6,8,6,true,now() FROM generate_series(1,6)n;
INSERT INTO public.learner_assessment_attempts(user_id,course_id,assessment_kind,attempt_number,cycle,attempt_in_cycle,status,question_ids,option_order,answers,score,question_count,passing_score,passed,submitted_at)
VALUES ('40000000-0000-0000-0000-000000000001','d31e2a90-b648-4c77-9a3b-04d8e6f12001','final',1,1,1,'submitted',ARRAY(SELECT 'f'||n FROM generate_series(1,24)n),'{}','{}',18,24,18,true,now());
"""
    sql(fixture)
    sql("""
INSERT INTO public.learner_assessment_attempts
 (id,user_id,course_id,assessment_kind,unit_number,attempt_number,question_ids,option_order,question_count,passing_score)
VALUES ('40000000-0000-0000-0000-000000000010','40000000-0000-0000-0000-000000000001','d31e2a90-b648-4c77-9a3b-04d8e6f12001','unit',1,2,
 ARRAY['q1','q2','q3','q4','q5','q6','q7','q8'],'{}',8,6);
""")
    def lock_answer(question_id, answer):
        query = f"""
BEGIN;
SET LOCAL ROLE service_role;
SELECT public.lock_unit_answer('40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000010','{question_id}',ARRAY['{answer}']);
SELECT pg_sleep(0.25);
COMMIT;
"""
        return sql(query).strip()
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        lock_results = list(pool.map(lambda pair: lock_answer(*pair), [('q1','A'), ('q1','B'), ('q2','C'), ('q3','D')]))
    assert lock_results[0] == lock_results[1] and lock_results[0] in ('["A"]', '["B"]'), lock_results
    assert lock_results[2:] == ['["C"]', '["D"]'], lock_results
    stored = sql("SELECT answers FROM public.learner_assessment_attempts WHERE id='40000000-0000-0000-0000-000000000010';").strip()
    assert stored == f'{{"q1": {lock_results[0]}, "q2": ["C"], "q3": ["D"]}}', stored
    print('PASS concurrency: four unit-answer requests preserve first and distinct answers',flush=True)
    def race(retry=False, *, held=False):
        # Each session holds a won row lock for 250ms, forcing real overlap.
        user_id = "40000000-0000-0000-0000-000000000001"
        claim = f"public.claim_held_certificate_issuance('{user_id}')" if held else (
            f"public.claim_certificate_issuance('{user_id}', {str(retry).lower()})"
        )
        query=f"BEGIN; SET LOCAL ROLE service_role; SELECT {claim}->>'claimed'; SELECT pg_sleep(0.25); COMMIT;"
        with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool: values=list(pool.map(lambda _:sql(query).strip(),range(12)))
        return values.count('true'),values.count('false')
    assert race(False)==(1,11), 'initial claim race must have exactly one winner'
    print('PASS concurrency: 12 sessions, exactly one initial claim',flush=True)
    sql("UPDATE public.certificate_issuances SET status='failed',claim_token=NULL;")
    assert race(False)==(0,12), 'automatic failures must not retry'
    assert race(True)==(1,11), 'explicit retry must have exactly one winner'
    print('PASS concurrency: automatic retry denied; exactly one explicit retry winner',flush=True)
    sql("UPDATE public.certificate_issuances SET status='reconciliation_required',claim_token=NULL;")
    assert race(True)==(0,12), 'ambiguous requests must not retry'
    assert sql('SELECT count(*)||\':\'||max(issue_attempts) FROM public.certificate_issuances;').strip()=='1:2'
    print('PASS reconciliation blocked; one issuance row, two claim attempts',flush=True)
    assert race(held=True)==(0,12), 'held release must not retry ambiguous dispatch'
    sql("UPDATE public.certificate_issuances SET status='failed', last_error_code='zapier_webhook_rejected', claim_token=NULL;")
    assert race(held=True)==(0,12), 'held release must not retry another failure'
    sql("UPDATE public.certificate_issuances SET last_error_code='configuration_missing';")
    assert race(held=True)==(1,11), 'held release must have exactly one winner for a missing webhook'
    sql("UPDATE public.certificate_issuances SET status='queued', claim_token=NULL;")
    assert race(held=True)==(0,12), 'held release must not retry queued rows'
    print('PASS held-release concurrency: 12 concurrent sessions, one missing-webhook claim, zero for queued/ambiguous/other failed rows',flush=True)
    print('Local evidence directory:',base)
finally:
    if started: call('pg_ctl','-D',str(base/'data'),'-m','fast','-w','stop')
