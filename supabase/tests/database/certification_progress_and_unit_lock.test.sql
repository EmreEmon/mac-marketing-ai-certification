BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;
SELECT plan(12);

INSERT INTO auth.users (id, email) VALUES
 ('50000000-0000-0000-0000-000000000001', 'progress-a@example.invalid'),
 ('50000000-0000-0000-0000-000000000002', 'progress-b@example.invalid');
INSERT INTO public.profiles (id, first_name, last_name, education_work_status) VALUES
 ('50000000-0000-0000-0000-000000000001', 'Progress', 'A', 'not_specified'),
 ('50000000-0000-0000-0000-000000000002', 'Progress', 'B', 'not_specified');
INSERT INTO public.learner_course_state (user_id, course_id) VALUES
 ('50000000-0000-0000-0000-000000000001', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001'),
 ('50000000-0000-0000-0000-000000000002', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001');

INSERT INTO public.learner_lesson_state (user_id, course_id, lesson_id, completed, completed_at, completion_source) VALUES
 ('50000000-0000-0000-0000-000000000001', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001', '1.1', true, pg_catalog.now(), 'player'),
 ('50000000-0000-0000-0000-000000000001', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001', '1.2', true, pg_catalog.now(), 'legacy_import'),
 ('50000000-0000-0000-0000-000000000002', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001', '2.1', true, pg_catalog.now(), 'player');

INSERT INTO public.learner_assessment_attempts
 (user_id, course_id, assessment_kind, unit_number, attempt_number, status, question_ids, option_order, answers, score, question_count, passing_score, passed, submitted_at)
VALUES
 ('50000000-0000-0000-0000-000000000001', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001', 'unit', 1, 1, 'submitted', ARRAY['q1','q2','q3','q4','q5','q6','q7','q8'], '{}', '{"q1":["A"]}', 6, 8, 6, true, pg_catalog.now()),
 ('50000000-0000-0000-0000-000000000001', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001', 'unit', 1, 2, 'submitted', ARRAY['q1','q2','q3','q4','q5','q6','q7','q8'], '{}', '{}', 5, 8, 6, false, pg_catalog.now());
INSERT INTO public.learner_assessment_attempts
 (id, user_id, course_id, assessment_kind, unit_number, attempt_number, question_ids, option_order, question_count, passing_score)
VALUES
 ('50000000-0000-0000-0000-000000000100', '50000000-0000-0000-0000-000000000001', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001', 'unit', 1, 3, ARRAY['q1','q2','q3','q4','q5','q6','q7','q8'], '{}', 8, 6);

INSERT INTO public.learner_assessment_attempts
 (user_id, course_id, assessment_kind, attempt_number, cycle, attempt_in_cycle, status, question_ids, option_order, score, question_count, passing_score, passed, submitted_at)
SELECT '50000000-0000-0000-0000-000000000001', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001', 'final', n, 1, n, 'submitted',
 ARRAY(SELECT 'f'||q FROM pg_catalog.generate_series(1,24) q), '{}', 16 - n, 24, 18, false, pg_catalog.now()
FROM pg_catalog.generate_series(1,2) AS n;
INSERT INTO public.learner_final_remediation_visits (user_id, course_id, cycle, unit_number, lesson_id) VALUES
 ('50000000-0000-0000-0000-000000000001', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001', 1, 1, '1.1'),
 ('50000000-0000-0000-0000-000000000002', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001', 1, 2, '2.1');

SELECT ok(NOT pg_catalog.has_function_privilege('anon', 'public.get_certification_progress(uuid)', 'EXECUTE'), 'anonymous callers cannot request progress');
SELECT ok(NOT pg_catalog.has_function_privilege('authenticated', 'public.get_certification_progress(uuid)', 'EXECUTE'), 'authenticated callers cannot select arbitrary progress');
SELECT ok(NOT pg_catalog.has_function_privilege('authenticated', 'public.lock_unit_answer(uuid,uuid,text,text[])', 'EXECUTE'), 'authenticated callers cannot bypass Edge answer validation');

SET LOCAL ROLE service_role;
SELECT is(public.get_certification_progress('50000000-0000-0000-0000-000000000001')->'lessons' @> '[{"lessonId":"1.1"}]'
    AND pg_catalog.jsonb_array_length(public.get_certification_progress('50000000-0000-0000-0000-000000000001')->'lessons') = 1,
    true, 'progress includes only current learner player evidence');
SELECT ok(public.get_certification_progress('50000000-0000-0000-0000-000000000001')->'units' @>
    '[{"unit":1,"attemptCount":2,"latestScore":5,"highestScore":6,"passed":true,"latestPassed":false}]',
    'unit summary excludes drafts and records both latest result and prior pass');
SELECT ok(public.get_certification_progress('50000000-0000-0000-0000-000000000001')->'final' @>
    '{"cycle":1,"attemptInCycle":2,"score":14,"highestScore":15,"totalAttemptCount":2,"visitedLessonIds":["1.1"]}'
    AND NOT public.get_certification_progress('50000000-0000-0000-0000-000000000001')->'final'->'visitedLessonIds' ? '2.1',
    'final summary has latest submitted result and only the learner remediation visits');
SELECT ok(NOT pg_catalog.jsonb_path_exists(public.get_certification_progress('50000000-0000-0000-0000-000000000001'), '$.**.answers'), 'progress never includes answers');
SELECT is(public.get_certification_progress('50000000-0000-0000-0000-000000000099'), NULL::jsonb, 'missing enrollment cannot acquire a progress snapshot');

SELECT is(public.lock_unit_answer('50000000-0000-0000-0000-000000000002','50000000-0000-0000-0000-000000000100','q1',ARRAY['A']), NULL::jsonb, 'lock is scoped to the verified learner');
SELECT is(public.lock_unit_answer('50000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000100','other',ARRAY['A']), NULL::jsonb, 'lock cannot write extra questions');
SELECT is(public.lock_unit_answer('50000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000100','q1',ARRAY['A']), '["A"]'::jsonb, 'first answer is persisted');
SELECT is(public.lock_unit_answer('50000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000100','q1',ARRAY['B']), '["A"]'::jsonb, 'retry returns the persisted first answer');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
