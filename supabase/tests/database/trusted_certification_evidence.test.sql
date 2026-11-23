BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;
SELECT plan(51);

SELECT has_table('public', 'learner_assessment_attempts', 'trusted assessment attempts exist');
SELECT has_table('public', 'learner_final_remediation_visits', 'trusted remediation visits exist');
SELECT has_table('public', 'certificate_issuances', 'certificate issuance records exist');
SELECT has_function('public', 'record_lesson_completion', ARRAY['text'], 'lesson evidence RPC exists');
SELECT has_function('public', 'get_certificate_eligibility', ARRAY[]::text[], 'derived eligibility RPC exists');
SELECT has_function('public', 'claim_certificate_issuance', ARRAY['uuid', 'boolean'], 'service issuance claim RPC exists');
SELECT ok((SELECT relrowsecurity FROM pg_catalog.pg_class WHERE oid = 'public.learner_assessment_attempts'::regclass), 'assessment attempt RLS is enabled');
SELECT ok((SELECT relrowsecurity FROM pg_catalog.pg_class WHERE oid = 'public.certificate_issuances'::regclass), 'certificate RLS is enabled');
SELECT ok(NOT pg_catalog.has_table_privilege('authenticated', 'public.learner_assessment_attempts', 'INSERT,UPDATE,DELETE'), 'browser cannot write authoritative attempts');
SELECT ok(NOT pg_catalog.has_table_privilege('authenticated', 'public.certificate_issuances', 'INSERT,UPDATE,DELETE'), 'browser cannot write certificate records');

INSERT INTO auth.users (id, email, email_confirmed_at, created_at, updated_at) VALUES
 ('30000000-0000-0000-0000-000000000001', 'cert-a@example.invalid', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
 ('30000000-0000-0000-0000-000000000002', 'cert-b@example.invalid', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
 ('30000000-0000-0000-0000-000000000003', 'cert-unenrolled@example.invalid', pg_catalog.now(), pg_catalog.now(), pg_catalog.now());
INSERT INTO public.profiles (id, first_name, last_name, education_work_status, marketing_consent) VALUES
 ('30000000-0000-0000-0000-000000000001', 'Cert', 'A', 'not_specified', false),
 ('30000000-0000-0000-0000-000000000002', 'Cert', 'B', 'not_specified', false),
 ('30000000-0000-0000-0000-000000000003', 'Cert', 'No Enrollment', 'not_specified', false);
INSERT INTO public.learner_course_state (user_id, course_id) VALUES
 ('30000000-0000-0000-0000-000000000001', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001'),
 ('30000000-0000-0000-0000-000000000002', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001');

SET LOCAL ROLE anon;
SELECT throws_ok($$SELECT public.record_lesson_completion('1.1')$$, '42501', NULL, 'anonymous lesson evidence is denied');
SELECT throws_ok($$SELECT public.get_certificate_eligibility()$$, '42501', NULL, 'anonymous eligibility is denied');
RESET ROLE;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '30000000-0000-0000-0000-000000000003';
SELECT throws_ok($$SELECT public.record_lesson_completion('1.1')$$, '42501', NULL, 'unenrolled lesson evidence is denied');
SELECT is((public.get_certificate_eligibility()->>'reason'), 'not_enrolled', 'unenrolled learner is ineligible');

SET LOCAL request.jwt.claim.sub = '30000000-0000-0000-0000-000000000001';
SELECT lives_ok($$SELECT public.record_lesson_completion('1.1')$$, 'enrolled learner can record one known lesson');
SELECT is((public.get_certificate_eligibility()->>'reason'), 'lessons_incomplete', 'missing lessons prevent eligibility');
SELECT throws_ok($$INSERT INTO public.learner_assessment_attempts
 (user_id,course_id,assessment_kind,unit_number,attempt_number,question_ids,option_order,question_count,passing_score)
 VALUES ('30000000-0000-0000-0000-000000000001','d31e2a90-b648-4c77-9a3b-04d8e6f12001','unit',1,1,
 ARRAY['q1','q2','q3','q4','q5','q6','q7','q8'],'{}',8,6)$$,
 '42501', NULL, 'browser cannot submit an authoritative attempt or score');
SELECT is((SELECT pg_catalog.count(*) FROM public.learner_lesson_state WHERE user_id = '30000000-0000-0000-0000-000000000002'), 0::bigint, 'learner A cannot create learner B evidence');
RESET ROLE;

INSERT INTO public.learner_lesson_state (user_id,course_id,lesson_id,completed,completed_at,completion_source)
SELECT '30000000-0000-0000-0000-000000000001', lesson.course_id, lesson.lesson_id, true, pg_catalog.now(), 'player'
FROM public.course_lessons AS lesson WHERE lesson.course_id = 'd31e2a90-b648-4c77-9a3b-04d8e6f12001'
ON CONFLICT (user_id,course_id,lesson_id) DO UPDATE SET completed=true, completed_at=EXCLUDED.completed_at, completion_source='player';

INSERT INTO public.learner_assessment_attempts
 (user_id,course_id,assessment_kind,unit_number,attempt_number,status,question_ids,option_order,answers,score,question_count,passing_score,passed,submitted_at)
SELECT '30000000-0000-0000-0000-000000000001','d31e2a90-b648-4c77-9a3b-04d8e6f12001','unit',unit_no,1,'submitted',
 ARRAY['q1','q2','q3','q4','q5','q6','q7','q8'],'{}','{}',6,8,6,true,pg_catalog.now()
FROM pg_catalog.generate_series(1,6) AS unit_no;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '30000000-0000-0000-0000-000000000001';
SELECT is((public.get_certificate_eligibility()->>'reason'), 'final_not_passed', 'missing final pass prevents eligibility');
RESET ROLE;

SELECT throws_ok($$INSERT INTO public.learner_assessment_attempts
 (user_id,course_id,assessment_kind,unit_number,attempt_number,status,question_ids,option_order,answers,score,question_count,passing_score,passed,submitted_at)
 VALUES ('30000000-0000-0000-0000-000000000002','d31e2a90-b648-4c77-9a3b-04d8e6f12001','unit',1,1,'submitted',
 ARRAY['q1','q2','q3','q4','q5','q6','q7','q8'],'{}','{}',5,8,6,true,pg_catalog.now())$$,
 '23514', NULL, 'unit 6-of-8 threshold is enforced by the database');

INSERT INTO public.learner_assessment_attempts
 (user_id,course_id,assessment_kind,attempt_number,cycle,attempt_in_cycle,status,question_ids,option_order,answers,score,question_count,passing_score,passed,submitted_at)
VALUES ('30000000-0000-0000-0000-000000000001','d31e2a90-b648-4c77-9a3b-04d8e6f12001','final',1,1,1,'submitted',
 ARRAY['f1','f2','f3','f4','f5','f6','f7','f8','f9','f10','f11','f12','f13','f14','f15','f16','f17','f18','f19','f20','f21','f22','f23','f24'],
 '{}','{}',18,24,18,true,pg_catalog.now());

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '30000000-0000-0000-0000-000000000001';
SELECT ok((public.get_certificate_eligibility()->>'eligible')::boolean, '35 lessons, six unit passes, and final 18-of-24 produce eligibility');
RESET ROLE;
SET LOCAL ROLE service_role;
SELECT ok((public.claim_certificate_issuance('30000000-0000-0000-0000-000000000001', false)->>'claimed')::boolean, 'first eligible issuance request atomically claims the certificate');
SELECT ok(NOT (public.claim_certificate_issuance('30000000-0000-0000-0000-000000000001', false)->>'claimed')::boolean, 'duplicate issuance request cannot create a second provider call');
RESET ROLE;

UPDATE public.certificate_issuances SET status='queued', claim_token=NULL
WHERE user_id='30000000-0000-0000-0000-000000000001';
SELECT is((SELECT status FROM public.certificate_issuances WHERE user_id='30000000-0000-0000-0000-000000000001'), 'queued', 'accepted Zapier request can be stored as queued');
SELECT is((SELECT pg_catalog.count(*) FROM public.certificate_issuances WHERE user_id='30000000-0000-0000-0000-000000000001'), 1::bigint, 'one learner/course has exactly one issuance record');
UPDATE public.certificate_issuances SET status='failed', claim_token=NULL
WHERE user_id='30000000-0000-0000-0000-000000000001';
SET LOCAL ROLE service_role;
SELECT ok(NOT (public.claim_certificate_issuance('30000000-0000-0000-0000-000000000001', false)->>'claimed')::boolean, 'automatic dispatch never retries failed issuance');
SELECT ok((public.claim_certificate_issuance('30000000-0000-0000-0000-000000000001', true)->>'claimed')::boolean, 'explicit retry may claim a failed issuance');
RESET ROLE;
UPDATE public.certificate_issuances SET status='reconciliation_required', claim_token=NULL
WHERE user_id='30000000-0000-0000-0000-000000000001';
SET LOCAL ROLE service_role;
SELECT ok(NOT (public.claim_certificate_issuance('30000000-0000-0000-0000-000000000001', false)->>'claimed')::boolean, 'automatic dispatch cannot retry ambiguous delivery');
SELECT ok(NOT (public.claim_certificate_issuance('30000000-0000-0000-0000-000000000001', true)->>'claimed')::boolean, 'manual retry cannot bypass reconciliation');
RESET ROLE;
SELECT is((SELECT issue_attempts FROM public.certificate_issuances WHERE user_id='30000000-0000-0000-0000-000000000001'), 2, 'only explicit retry increments attempts');
SELECT ok(NOT pg_catalog.has_function_privilege('authenticated', 'public.claim_certificate_issuance(uuid,boolean)', 'EXECUTE'), 'learners cannot execute service claim');
SELECT ok(NOT pg_catalog.has_function_privilege('anon', 'public.claim_certificate_issuance(uuid,boolean)', 'EXECUTE'), 'anonymous clients cannot execute service claim');
SELECT ok(pg_catalog.has_function_privilege('service_role', 'public.claim_certificate_issuance(uuid,boolean)', 'EXECUTE'), 'service role can execute claim');
SELECT ok(pg_catalog.to_regprocedure('public.claim_certificate_issuance(boolean)') IS NULL, 'browser-callable claim overload removed');
SET LOCAL ROLE anon;
SELECT throws_ok($$SELECT public.claim_certificate_issuance('30000000-0000-0000-0000-000000000001', false)$$, '42501', NULL, 'anonymous claim denied');
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT throws_ok($$SELECT public.claim_certificate_issuance('30000000-0000-0000-0000-000000000001', false)$$, '42501', NULL, 'eligible learner direct claim denied');
SELECT throws_ok($$SELECT public.get_certificate_eligibility_for_user('30000000-0000-0000-0000-000000000002')$$, '42501', NULL, 'learner cannot inspect another identity through service helper');
RESET ROLE;
SET LOCAL ROLE service_role;
SELECT is(public.claim_certificate_issuance('30000000-0000-0000-0000-000000000003', false)->>'reason', 'not_enrolled', 'service claims still enforce learner eligibility');
SELECT throws_ok($$SELECT public.claim_certificate_issuance(NULL, false)$$, '42501', NULL, 'service claim requires a learner identity');
RESET ROLE;
SELECT has_function('public', 'claim_held_certificate_issuance', ARRAY['uuid'], 'held-release claim RPC exists');
SELECT ok(pg_catalog.has_function_privilege('service_role', 'public.claim_held_certificate_issuance(uuid)', 'EXECUTE'), 'service role can execute the held-release claim');
SET LOCAL ROLE anon;
SELECT throws_ok($$SELECT public.claim_held_certificate_issuance('30000000-0000-0000-0000-000000000001')$$, '42501', NULL, 'anonymous held-release claim is denied');
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT throws_ok($$SELECT public.claim_held_certificate_issuance('30000000-0000-0000-0000-000000000001')$$, '42501', NULL, 'learner held-release claim is denied');
RESET ROLE;
SET LOCAL ROLE service_role;
SELECT is(public.claim_held_certificate_issuance('30000000-0000-0000-0000-000000000003')->>'reason', 'not_enrolled', 'held release still requires trusted eligibility');
SELECT is(public.claim_held_certificate_issuance('30000000-0000-0000-0000-000000000001')->>'claimed', 'false', 'held release cannot retry ambiguous delivery');
RESET ROLE;
UPDATE public.certificate_issuances SET status='queued'
WHERE user_id='30000000-0000-0000-0000-000000000001';
SET LOCAL ROLE service_role;
SELECT is(public.claim_held_certificate_issuance('30000000-0000-0000-0000-000000000001')->>'claimed', 'false', 'held release cannot retry a queued issuance');
RESET ROLE;
UPDATE public.certificate_issuances SET status='failed', last_error_code='zapier_webhook_rejected'
WHERE user_id='30000000-0000-0000-0000-000000000001';
SET LOCAL ROLE service_role;
SELECT is(public.claim_held_certificate_issuance('30000000-0000-0000-0000-000000000001')->>'claimed', 'false', 'held release does not retry a webhook rejection');
RESET ROLE;
UPDATE public.certificate_issuances SET last_error_code='configuration_missing'
WHERE user_id='30000000-0000-0000-0000-000000000001';
SET LOCAL ROLE service_role;
SELECT is(public.claim_held_certificate_issuance('30000000-0000-0000-0000-000000000001')->>'claimed', 'true', 'held release retries a prior missing-webhook failure');
SELECT is(public.claim_held_certificate_issuance('30000000-0000-0000-0000-000000000001')->>'claimed', 'false', 'held release cannot claim the same issuance twice');
RESET ROLE;
SELECT is((SELECT issue_attempts FROM public.certificate_issuances WHERE user_id='30000000-0000-0000-0000-000000000001'), 3, 'held retry uses the existing atomic claim and keeps the attempt history');
DELETE FROM public.certificate_issuances WHERE user_id='30000000-0000-0000-0000-000000000001';
SET LOCAL ROLE service_role;
SELECT is(public.claim_held_certificate_issuance('30000000-0000-0000-0000-000000000001')->>'claimed', 'true', 'held release can claim an eligible learner without an issuance row');
RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
