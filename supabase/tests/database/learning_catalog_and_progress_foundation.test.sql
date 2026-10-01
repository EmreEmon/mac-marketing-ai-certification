BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;

SELECT plan(53);

SELECT has_table('public', 'course_units', 'course_units exists');
SELECT has_table('public', 'course_lessons', 'course_lessons exists');
SELECT has_table('public', 'learner_unit_state', 'learner_unit_state exists');
SELECT has_table('public', 'learner_lesson_state', 'learner_lesson_state exists');

SELECT is(
    (SELECT pg_catalog.count(*) FROM public.course_units
     WHERE course_id = 'd31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid),
    6::bigint,
    'MAC v1 has exactly six units'
);

SELECT is(
    (SELECT pg_catalog.count(*) FROM public.course_lessons
     WHERE course_id = 'd31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid),
    35::bigint,
    'MAC v1 has exactly 35 lessons'
);

WITH expected(unit_number, unit_order, code, title) AS (
    VALUES
        (1::smallint, 1::smallint, 'READINESS'::text, 'Readiness'::text),
        (2::smallint, 2::smallint, 'CREATIVITY'::text, 'Creativity'::text),
        (3::smallint, 3::smallint, 'EXPERIENCE'::text, 'Experience'::text),
        (4::smallint, 4::smallint, 'GROWTH'::text, 'Growth'::text),
        (5::smallint, 5::smallint, 'ALLIANCE'::text, 'Alliance'::text),
        (6::smallint, 6::smallint, 'TRUST'::text, 'Trust'::text)
)
SELECT is(
    (SELECT pg_catalog.count(*) FROM expected AS e
     WHERE NOT EXISTS (
         SELECT 1 FROM public.course_units AS actual
         WHERE actual.course_id = 'd31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid
           AND actual.unit_number = e.unit_number
           AND actual.unit_order = e.unit_order
           AND actual.code = e.code
           AND actual.title = e.title
     )),
    0::bigint,
    'MAC v1 unit numbers, order, codes, and titles match the repository sources'
);

WITH expected(lesson_id, unit_number, lesson_order) AS (
    VALUES
        ('1.1'::text, 1::smallint, 1::smallint),
        ('1.2'::text, 1::smallint, 2::smallint),
        ('1.3'::text, 1::smallint, 3::smallint),
        ('1.4'::text, 1::smallint, 4::smallint),
        ('1.5'::text, 1::smallint, 5::smallint),
        ('1.6'::text, 1::smallint, 6::smallint),
        ('1.7'::text, 1::smallint, 7::smallint),
        ('2.1'::text, 2::smallint, 1::smallint),
        ('2.2'::text, 2::smallint, 2::smallint),
        ('2.3'::text, 2::smallint, 3::smallint),
        ('2.4'::text, 2::smallint, 4::smallint),
        ('2.5'::text, 2::smallint, 5::smallint),
        ('2.6'::text, 2::smallint, 6::smallint),
        ('3.1'::text, 3::smallint, 1::smallint),
        ('3.2'::text, 3::smallint, 2::smallint),
        ('3.3'::text, 3::smallint, 3::smallint),
        ('3.4'::text, 3::smallint, 4::smallint),
        ('3.5'::text, 3::smallint, 5::smallint),
        ('4.1'::text, 4::smallint, 1::smallint),
        ('4.2'::text, 4::smallint, 2::smallint),
        ('4.3'::text, 4::smallint, 3::smallint),
        ('4.4'::text, 4::smallint, 4::smallint),
        ('4.5'::text, 4::smallint, 5::smallint),
        ('4.6'::text, 4::smallint, 6::smallint),
        ('4.7'::text, 4::smallint, 7::smallint),
        ('5.1'::text, 5::smallint, 1::smallint),
        ('5.2'::text, 5::smallint, 2::smallint),
        ('5.3'::text, 5::smallint, 3::smallint),
        ('5.4'::text, 5::smallint, 4::smallint),
        ('5.5'::text, 5::smallint, 5::smallint),
        ('6.1'::text, 6::smallint, 1::smallint),
        ('6.2'::text, 6::smallint, 2::smallint),
        ('6.3'::text, 6::smallint, 3::smallint),
        ('6.4'::text, 6::smallint, 4::smallint),
        ('6.5'::text, 6::smallint, 5::smallint)
)
SELECT is(
    (SELECT pg_catalog.count(*) FROM expected AS e
     WHERE NOT EXISTS (
         SELECT 1 FROM public.course_lessons AS actual
         WHERE actual.course_id = 'd31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid
           AND actual.lesson_id = e.lesson_id
           AND actual.unit_number = e.unit_number
           AND actual.lesson_order = e.lesson_order
     )),
    0::bigint,
    'MAC v1 lesson IDs, assignments, and order match the production manifest'
);

SELECT is(
    (SELECT pg_catalog.count(*)
     FROM public.course_lessons AS lesson
     LEFT JOIN public.course_units AS unit
       ON unit.course_id = lesson.course_id AND unit.unit_number = lesson.unit_number
     WHERE lesson.course_id = 'd31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid
       AND unit.course_id IS NULL),
    0::bigint,
    'every MAC v1 lesson belongs to a valid unit in the same course'
);

SELECT is(
    (SELECT pg_catalog.count(*) FROM public.course_lessons
     WHERE course_id = 'd31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid
       AND NOT required_for_completion),
    0::bigint,
    'all current MAC v1 lessons are required for completion'
);

SELECT throws_ok(
    $$INSERT INTO public.course_units (course_id, unit_number, unit_order, code, title)
      VALUES ('d31e2a90-b648-4c77-9a3b-04d8e6f12001', 1, 99, 'DUPLICATE', 'Duplicate')$$,
    '23505', NULL,
    'duplicate unit identity is rejected'
);

SELECT throws_ok(
    $$INSERT INTO public.course_units (course_id, unit_number, unit_order, code, title)
      VALUES ('d31e2a90-b648-4c77-9a3b-04d8e6f12001', 99, 1, 'DUPLICATE_ORDER', 'Duplicate order')$$,
    '23505', NULL,
    'duplicate unit order within a course is rejected'
);

SELECT throws_ok(
    $$INSERT INTO public.course_lessons (course_id, lesson_id, unit_number, lesson_order)
      VALUES ('d31e2a90-b648-4c77-9a3b-04d8e6f12001', '1.1', 1, 99)$$,
    '23505', NULL,
    'duplicate lesson identity within a course is rejected'
);

SELECT throws_ok(
    $$INSERT INTO public.course_lessons (course_id, lesson_id, unit_number, lesson_order)
      VALUES ('d31e2a90-b648-4c77-9a3b-04d8e6f12001', '99.1', 99, 1)$$,
    '23503', NULL,
    'lesson catalog rows cannot reference a nonexistent course unit'
);

SELECT ok(
    (SELECT relrowsecurity FROM pg_catalog.pg_class
     WHERE oid = 'public.learner_unit_state'::regclass),
    'RLS is enabled on learner_unit_state'
);

SELECT ok(
    (SELECT relrowsecurity FROM pg_catalog.pg_class
     WHERE oid = 'public.learner_lesson_state'::regclass),
    'RLS is enabled on learner_lesson_state'
);

SELECT ok(
    NOT pg_catalog.has_table_privilege('anon', 'public.learner_unit_state', 'SELECT'),
    'anonymous has no learner_unit_state SELECT grant'
);

SELECT ok(
    NOT pg_catalog.has_table_privilege('anon', 'public.learner_lesson_state', 'SELECT'),
    'anonymous has no learner_lesson_state SELECT grant'
);

SELECT ok(
    pg_catalog.has_table_privilege('authenticated', 'public.learner_unit_state', 'SELECT')
    AND NOT pg_catalog.has_table_privilege('authenticated', 'public.learner_unit_state', 'INSERT,UPDATE,DELETE'),
    'authenticated has read-only learner_unit_state privileges'
);

SELECT ok(
    pg_catalog.has_table_privilege('authenticated', 'public.learner_lesson_state', 'SELECT')
    AND NOT pg_catalog.has_table_privilege('authenticated', 'public.learner_lesson_state', 'INSERT,UPDATE,DELETE'),
    'authenticated has read-only learner_lesson_state privileges'
);

-- Transaction-scoped fixtures. These UUIDs are reserved for this test only.
INSERT INTO auth.users (id, email, email_confirmed_at, created_at, updated_at)
VALUES
    ('10000000-0000-0000-0000-000000000001', 'phase1-a@example.invalid', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
    ('10000000-0000-0000-0000-000000000002', 'phase1-b@example.invalid', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
    ('10000000-0000-0000-0000-000000000003', 'phase1-unenrolled@example.invalid', pg_catalog.now(), pg_catalog.now(), pg_catalog.now());

INSERT INTO public.profiles (
    id, first_name, last_name, education_work_status, marketing_consent
)
VALUES
    ('10000000-0000-0000-0000-000000000001', 'Test', 'Learner A', 'not_specified', false),
    ('10000000-0000-0000-0000-000000000002', 'Test', 'Learner B', 'not_specified', false),
    ('10000000-0000-0000-0000-000000000003', 'Test', 'Unenrolled', 'not_specified', false);

INSERT INTO public.courses (id, code, version, title, published)
VALUES ('20000000-0000-0000-0000-000000000001', 'TEST', '1', 'Unpublished test course', false);

INSERT INTO public.course_units (course_id, unit_number, unit_order, code, title)
VALUES ('20000000-0000-0000-0000-000000000001', 99, 1, 'TEST_UNIT', 'Test unit');

INSERT INTO public.course_lessons (course_id, lesson_id, unit_number, lesson_order)
VALUES ('20000000-0000-0000-0000-000000000001', '99.1', 99, 1);

INSERT INTO public.learner_course_state (user_id, course_id, state_revision)
VALUES ('10000000-0000-0000-0000-000000000001', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001', 1);

-- Omit state_revision so the assertion below exercises the column default.
INSERT INTO public.learner_course_state (user_id, course_id)
VALUES ('10000000-0000-0000-0000-000000000002', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001');

INSERT INTO public.learner_unit_state (user_id, course_id, unit_number)
VALUES
    ('10000000-0000-0000-0000-000000000001', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001', 1),
    ('10000000-0000-0000-0000-000000000002', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001', 1);

INSERT INTO public.learner_lesson_state (user_id, course_id, lesson_id)
VALUES
    ('10000000-0000-0000-0000-000000000001', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001', '1.1'),
    ('10000000-0000-0000-0000-000000000002', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001', '1.1');

SELECT is(
    (SELECT state_revision FROM public.learner_course_state
     WHERE user_id = '10000000-0000-0000-0000-000000000002'
       AND course_id = 'd31e2a90-b648-4c77-9a3b-04d8e6f12001'),
    0::bigint,
    'state revision defaults to zero'
);

SELECT throws_ok(
    $$UPDATE public.learner_course_state SET state_revision = 0
      WHERE user_id = '10000000-0000-0000-0000-000000000001'
        AND course_id = 'd31e2a90-b648-4c77-9a3b-04d8e6f12001'$$,
    '23514', NULL,
    'state revision cannot decrease'
);

SELECT throws_ok(
    $$UPDATE public.learner_course_state SET legacy_import_version = 1
      WHERE user_id = '10000000-0000-0000-0000-000000000001'
        AND course_id = 'd31e2a90-b648-4c77-9a3b-04d8e6f12001'$$,
    '23514', NULL,
    'legacy import version and timestamp must be recorded together'
);

SELECT throws_ok(
    $$INSERT INTO public.learner_unit_state (user_id, course_id, unit_number)
      VALUES ('10000000-0000-0000-0000-000000000001', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001', 1)$$,
    '23505', NULL,
    'duplicate learner course unit state is rejected'
);

SELECT throws_ok(
    $$INSERT INTO public.learner_lesson_state (user_id, course_id, lesson_id)
      VALUES ('10000000-0000-0000-0000-000000000001', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001', '1.1')$$,
    '23505', NULL,
    'duplicate learner course lesson state is rejected'
);

SELECT throws_ok(
    $$INSERT INTO public.learner_unit_state (user_id, course_id, unit_number)
      VALUES ('10000000-0000-0000-0000-000000000003', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001', 1)$$,
    '23503', NULL,
    'an unenrolled learner cannot receive unit state'
);

SELECT throws_ok(
    $$INSERT INTO public.learner_lesson_state (user_id, course_id, lesson_id)
      VALUES ('10000000-0000-0000-0000-000000000003', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001', '1.1')$$,
    '23503', NULL,
    'an unenrolled learner cannot receive lesson state'
);

SELECT throws_ok(
    $$INSERT INTO public.learner_unit_state (user_id, course_id, unit_number)
      VALUES ('10000000-0000-0000-0000-000000000001', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001', 99)$$,
    '23503', NULL,
    'a learner state row cannot combine a course with another course unit'
);

SELECT throws_ok(
    $$INSERT INTO public.learner_lesson_state (user_id, course_id, lesson_id)
      VALUES ('10000000-0000-0000-0000-000000000001', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001', '99.1')$$,
    '23503', NULL,
    'a learner state row cannot combine a course with another course lesson'
);

SELECT throws_ok(
    $$INSERT INTO public.learner_lesson_state
        (user_id, course_id, lesson_id, completed, completed_at, completion_source)
      VALUES
        ('10000000-0000-0000-0000-000000000001', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001',
         '1.2', true, pg_catalog.now(), 'god_mode')$$,
    '23514', NULL,
    'God Mode is not an allowed lesson completion source'
);

SELECT throws_ok(
    $$INSERT INTO public.learner_lesson_state
        (user_id, course_id, lesson_id, completed)
      VALUES
        ('10000000-0000-0000-0000-000000000001', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001', '1.3', true)$$,
    '23514', NULL,
    'completed lesson state requires a completion timestamp and source'
);

SELECT throws_ok(
    $$INSERT INTO public.learner_course_state (user_id, course_id, state_revision)
      VALUES ('10000000-0000-0000-0000-000000000001',
              '20000000-0000-0000-0000-000000000001', -1)$$,
    '23514', NULL,
    'state revision cannot be negative'
);

SELECT throws_ok(
    $$INSERT INTO public.learner_unit_state
        (user_id, course_id, unit_number, onboarding_completed)
      VALUES
        ('10000000-0000-0000-0000-000000000001',
         'd31e2a90-b648-4c77-9a3b-04d8e6f12001', 2, true)$$,
    '23514', NULL,
    'unit onboarding completion requires its timestamp'
);

SELECT throws_ok(
    $$INSERT INTO public.learner_lesson_state
        (user_id, course_id, lesson_id, briefing_entered)
      VALUES
        ('10000000-0000-0000-0000-000000000001',
         'd31e2a90-b648-4c77-9a3b-04d8e6f12001', '1.4', true)$$,
    '23514', NULL,
    'briefing entry requires its timestamp'
);

SET LOCAL ROLE anon;

SELECT throws_ok(
    $$SELECT * FROM public.learner_unit_state$$,
    '42501', NULL,
    'anonymous learner-unit-state access is denied'
);

SELECT throws_ok(
    $$SELECT * FROM public.learner_lesson_state$$,
    '42501', NULL,
    'anonymous learner-lesson-state access is denied'
);

SELECT is(
    (SELECT pg_catalog.count(*) FROM public.course_units),
    6::bigint,
    'anonymous users can read only the six published MAC units'
);

SELECT is(
    (SELECT pg_catalog.count(*) FROM public.course_lessons),
    35::bigint,
    'anonymous users can read only the 35 published MAC lessons'
);

SELECT is(
    (SELECT pg_catalog.count(*) FROM public.course_units
     WHERE course_id = '20000000-0000-0000-0000-000000000001'),
    0::bigint,
    'unpublished course units are hidden from anonymous users'
);

SELECT is(
    (SELECT pg_catalog.count(*) FROM public.course_lessons
     WHERE course_id = '20000000-0000-0000-0000-000000000001'),
    0::bigint,
    'unpublished course lessons are hidden from anonymous users'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-000000000001';

SELECT is(
    (SELECT pg_catalog.count(*) FROM public.course_units
     WHERE course_id = 'd31e2a90-b648-4c77-9a3b-04d8e6f12001'),
    6::bigint,
    'authenticated learners can read published MAC units'
);

SELECT is(
    (SELECT pg_catalog.count(*) FROM public.course_lessons
     WHERE course_id = 'd31e2a90-b648-4c77-9a3b-04d8e6f12001'),
    35::bigint,
    'authenticated learners can read published MAC lessons'
);

SELECT is(
    (SELECT pg_catalog.count(*) FROM public.learner_unit_state),
    1::bigint,
    'authenticated learner reads exactly their own unit state'
);

SELECT is(
    (SELECT pg_catalog.count(*) FROM public.learner_unit_state
     WHERE user_id = '10000000-0000-0000-0000-000000000002'),
    0::bigint,
    'authenticated learner cannot read another learner unit state'
);

SELECT is(
    (SELECT pg_catalog.count(*) FROM public.learner_lesson_state),
    1::bigint,
    'authenticated learner reads exactly their own lesson state'
);

SELECT is(
    (SELECT pg_catalog.count(*) FROM public.learner_lesson_state
     WHERE user_id = '10000000-0000-0000-0000-000000000002'),
    0::bigint,
    'authenticated learner cannot read another learner lesson state'
);

SELECT throws_ok(
    $$INSERT INTO public.learner_unit_state (user_id, course_id, unit_number)
      VALUES ('10000000-0000-0000-0000-000000000002', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001', 2)$$,
    '42501', NULL,
    'authenticated learner cannot insert another learner unit state'
);

SELECT throws_ok(
    $$INSERT INTO public.learner_lesson_state (user_id, course_id, lesson_id)
      VALUES ('10000000-0000-0000-0000-000000000002', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001', '1.2')$$,
    '42501', NULL,
    'authenticated learner cannot insert another learner lesson state'
);

SELECT throws_ok(
    $$INSERT INTO public.learner_lesson_state
        (user_id, course_id, lesson_id, completed, completed_at, completion_source)
      VALUES
        ('10000000-0000-0000-0000-000000000001', 'd31e2a90-b648-4c77-9a3b-04d8e6f12001',
         '1.2', true, pg_catalog.now(), 'player')$$,
    '42501', NULL,
    'authenticated learner cannot directly manufacture their own completion evidence'
);

SELECT throws_ok(
    $$DELETE FROM public.learner_unit_state
      WHERE user_id = '10000000-0000-0000-0000-000000000001'$$,
    '42501', NULL,
    'authenticated learner cannot directly delete their own unit state'
);

SELECT throws_ok(
    $$DELETE FROM public.learner_lesson_state
      WHERE user_id = '10000000-0000-0000-0000-000000000001'$$,
    '42501', NULL,
    'authenticated learner cannot directly delete their own lesson state'
);

SELECT throws_ok(
    $$UPDATE public.learner_unit_state SET onboarding_completed = true
      WHERE user_id = '10000000-0000-0000-0000-000000000002'$$,
    '42501', NULL,
    'authenticated learner cannot update another learner unit state'
);

SELECT throws_ok(
    $$UPDATE public.learner_lesson_state SET briefing_entered = true
      WHERE user_id = '10000000-0000-0000-0000-000000000002'$$,
    '42501', NULL,
    'authenticated learner cannot update another learner lesson state'
);

RESET ROLE;

-- Raise on any failed assertion so direct SQL execution is as strict as pg_prove.
SELECT * FROM finish(true);
ROLLBACK;
