-- Phase 1: additive learning catalog and dormant progress-state foundation.
-- The frontend remains localStorage-authoritative until a later migration and
-- controlled write operations explicitly switch that authority.
BEGIN;

CREATE TABLE public.course_units (
    course_id uuid NOT NULL REFERENCES public.courses (id) ON DELETE CASCADE,
    unit_number smallint NOT NULL,
    unit_order smallint NOT NULL,
    code text NOT NULL,
    title text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    PRIMARY KEY (course_id, unit_number),
    CONSTRAINT course_units_course_order_unique UNIQUE (course_id, unit_order),
    CONSTRAINT course_units_course_code_unique UNIQUE (course_id, code),
    CONSTRAINT course_units_unit_number_valid CHECK (unit_number > 0),
    CONSTRAINT course_units_unit_order_valid CHECK (unit_order > 0),
    CONSTRAINT course_units_code_valid CHECK (
        code = pg_catalog.btrim(code)
        AND pg_catalog.char_length(code) BETWEEN 1 AND 50
        AND code ~ '^[A-Z][A-Z0-9_]*$'
    ),
    CONSTRAINT course_units_title_valid CHECK (
        title = pg_catalog.btrim(title)
        AND pg_catalog.char_length(title) BETWEEN 1 AND 200
    )
);

CREATE TABLE public.course_lessons (
    course_id uuid NOT NULL,
    lesson_id text NOT NULL,
    unit_number smallint NOT NULL,
    lesson_order smallint NOT NULL,
    required_for_completion boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    PRIMARY KEY (course_id, lesson_id),
    CONSTRAINT course_lessons_unit_fkey
        FOREIGN KEY (course_id, unit_number)
        REFERENCES public.course_units (course_id, unit_number)
        ON DELETE CASCADE,
    CONSTRAINT course_lessons_unit_order_unique
        UNIQUE (course_id, unit_number, lesson_order),
    CONSTRAINT course_lessons_lesson_id_valid CHECK (
        lesson_id = pg_catalog.btrim(lesson_id)
        AND pg_catalog.char_length(lesson_id) BETWEEN 1 AND 50
        AND lesson_id ~ '^[1-9][0-9]*\.[1-9][0-9]*$'
    ),
    CONSTRAINT course_lessons_lesson_order_valid CHECK (lesson_order > 0)
);

ALTER TABLE public.learner_course_state
    ADD COLUMN state_revision bigint NOT NULL DEFAULT 0,
    ADD COLUMN legacy_import_version smallint,
    ADD COLUMN legacy_imported_at timestamptz,
    ADD CONSTRAINT learner_course_state_revision_valid CHECK (state_revision >= 0),
    ADD CONSTRAINT learner_course_state_legacy_import_consistent CHECK (
        (legacy_import_version IS NULL AND legacy_imported_at IS NULL)
        OR (legacy_import_version > 0 AND legacy_imported_at IS NOT NULL)
    );

CREATE TABLE public.learner_unit_state (
    user_id uuid NOT NULL,
    course_id uuid NOT NULL,
    unit_number smallint NOT NULL,
    onboarding_completed boolean NOT NULL DEFAULT false,
    onboarding_completed_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    PRIMARY KEY (user_id, course_id, unit_number),
    CONSTRAINT learner_unit_state_enrollment_fkey
        FOREIGN KEY (user_id, course_id)
        REFERENCES public.learner_course_state (user_id, course_id)
        ON DELETE CASCADE,
    CONSTRAINT learner_unit_state_unit_fkey
        FOREIGN KEY (course_id, unit_number)
        REFERENCES public.course_units (course_id, unit_number)
        ON DELETE CASCADE,
    CONSTRAINT learner_unit_state_onboarding_consistent CHECK (
        (onboarding_completed AND onboarding_completed_at IS NOT NULL)
        OR (NOT onboarding_completed AND onboarding_completed_at IS NULL)
    )
);

CREATE TABLE public.learner_lesson_state (
    user_id uuid NOT NULL,
    course_id uuid NOT NULL,
    lesson_id text NOT NULL,
    briefing_entered boolean NOT NULL DEFAULT false,
    briefing_entered_at timestamptz,
    completed boolean NOT NULL DEFAULT false,
    completed_at timestamptz,
    completion_source text,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    PRIMARY KEY (user_id, course_id, lesson_id),
    CONSTRAINT learner_lesson_state_enrollment_fkey
        FOREIGN KEY (user_id, course_id)
        REFERENCES public.learner_course_state (user_id, course_id)
        ON DELETE CASCADE,
    CONSTRAINT learner_lesson_state_lesson_fkey
        FOREIGN KEY (course_id, lesson_id)
        REFERENCES public.course_lessons (course_id, lesson_id)
        ON DELETE CASCADE,
    CONSTRAINT learner_lesson_state_briefing_consistent CHECK (
        (briefing_entered AND briefing_entered_at IS NOT NULL)
        OR (NOT briefing_entered AND briefing_entered_at IS NULL)
    ),
    CONSTRAINT learner_lesson_state_completion_consistent CHECK (
        (completed AND completed_at IS NOT NULL AND completion_source IS NOT NULL)
        OR (NOT completed AND completed_at IS NULL AND completion_source IS NULL)
    ),
    CONSTRAINT learner_lesson_state_completion_source_valid CHECK (
        completion_source IS NULL OR completion_source IN ('player', 'legacy_import')
    )
);

CREATE INDEX learner_unit_state_unit_lookup_idx
    ON public.learner_unit_state (course_id, unit_number);
CREATE INDEX learner_lesson_state_lesson_lookup_idx
    ON public.learner_lesson_state (course_id, lesson_id);

CREATE OR REPLACE FUNCTION public.enforce_course_state_revision_monotonic()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
    IF NEW.state_revision < OLD.state_revision THEN
        RAISE EXCEPTION 'learner course state revision cannot decrease'
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.enforce_course_state_revision_monotonic()
FROM PUBLIC, anon, authenticated;

CREATE TRIGGER learner_course_state_revision_monotonic
BEFORE UPDATE OF state_revision ON public.learner_course_state
FOR EACH ROW EXECUTE FUNCTION public.enforce_course_state_revision_monotonic();

CREATE TRIGGER learner_unit_state_set_updated_at
BEFORE UPDATE ON public.learner_unit_state
FOR EACH ROW EXECUTE FUNCTION public.set_registration_updated_at();

CREATE TRIGGER learner_lesson_state_set_updated_at
BEFORE UPDATE ON public.learner_lesson_state
FOR EACH ROW EXECUTE FUNCTION public.set_registration_updated_at();

-- Exact MAC v1 units. Codes come from course-content.json; unit number, order,
-- and title come from the current production lesson manifest.
INSERT INTO public.course_units (course_id, unit_number, unit_order, code, title)
VALUES
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, 1, 1, 'READINESS', 'Readiness'),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, 2, 2, 'CREATIVITY', 'Creativity'),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, 3, 3, 'EXPERIENCE', 'Experience'),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, 4, 4, 'GROWTH', 'Growth'),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, 5, 5, 'ALLIANCE', 'Alliance'),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, 6, 6, 'TRUST', 'Trust')
ON CONFLICT (course_id, unit_number) DO NOTHING;

-- The manifest remains the content authority; this table stores only the
-- stable identity and ordering needed to validate progress evidence.
INSERT INTO public.course_lessons (
    course_id, lesson_id, unit_number, lesson_order, required_for_completion
)
VALUES
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '1.1', 1, 1, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '1.2', 1, 2, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '1.3', 1, 3, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '1.4', 1, 4, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '1.5', 1, 5, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '1.6', 1, 6, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '1.7', 1, 7, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '2.1', 2, 1, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '2.2', 2, 2, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '2.3', 2, 3, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '2.4', 2, 4, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '2.5', 2, 5, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '2.6', 2, 6, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '3.1', 3, 1, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '3.2', 3, 2, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '3.3', 3, 3, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '3.4', 3, 4, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '3.5', 3, 5, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '4.1', 4, 1, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '4.2', 4, 2, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '4.3', 4, 3, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '4.4', 4, 4, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '4.5', 4, 5, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '4.6', 4, 6, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '4.7', 4, 7, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '5.1', 5, 1, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '5.2', 5, 2, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '5.3', 5, 3, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '5.4', 5, 4, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '5.5', 5, 5, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '6.1', 6, 1, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '6.2', 6, 2, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '6.3', 6, 3, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '6.4', 6, 4, true),
    ('d31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid, '6.5', 6, 5, true)
ON CONFLICT (course_id, lesson_id) DO NOTHING;

-- Do not silently accept drift in an existing database. The migration either
-- leaves the exact MAC v1 catalog in place or fails atomically.
DO $catalog_seed_check$
DECLARE
    v_course_id CONSTANT uuid := 'd31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid;
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM public.courses
        WHERE id = v_course_id AND code = 'MAC' AND version = '1'
    ) THEN
        RAISE EXCEPTION 'The deterministic MAC course identity does not match MAC version 1.';
    END IF;

    IF (SELECT pg_catalog.count(*) FROM public.course_units WHERE course_id = v_course_id) <> 6
        OR EXISTS (
            SELECT 1
            FROM (VALUES
                (1::smallint, 1::smallint, 'READINESS'::text, 'Readiness'::text),
                (2::smallint, 2::smallint, 'CREATIVITY'::text, 'Creativity'::text),
                (3::smallint, 3::smallint, 'EXPERIENCE'::text, 'Experience'::text),
                (4::smallint, 4::smallint, 'GROWTH'::text, 'Growth'::text),
                (5::smallint, 5::smallint, 'ALLIANCE'::text, 'Alliance'::text),
                (6::smallint, 6::smallint, 'TRUST'::text, 'Trust'::text)
            ) AS expected(unit_number, unit_order, code, title)
            WHERE NOT EXISTS (
                SELECT 1 FROM public.course_units AS actual
                WHERE actual.course_id = v_course_id
                  AND actual.unit_number = expected.unit_number
                  AND actual.unit_order = expected.unit_order
                  AND actual.code = expected.code
                  AND actual.title = expected.title
            )
        ) THEN
        RAISE EXCEPTION 'MAC v1 unit seed does not match the production curriculum.';
    END IF;

    IF (SELECT pg_catalog.count(*) FROM public.course_lessons WHERE course_id = v_course_id) <> 35
        OR EXISTS (
            SELECT 1
            FROM (VALUES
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
            ) AS expected(lesson_id, unit_number, lesson_order)
            WHERE NOT EXISTS (
                SELECT 1 FROM public.course_lessons AS actual
                WHERE actual.course_id = v_course_id
                  AND actual.lesson_id = expected.lesson_id
                  AND actual.unit_number = expected.unit_number
                  AND actual.lesson_order = expected.lesson_order
                  AND actual.required_for_completion
            )
        ) THEN
        RAISE EXCEPTION 'MAC v1 lesson seed does not match the production lesson manifest.';
    END IF;
END;
$catalog_seed_check$;

ALTER TABLE public.course_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learner_unit_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learner_lesson_state ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
    public.course_units,
    public.course_lessons,
    public.learner_unit_state,
    public.learner_lesson_state
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE public.course_units, public.course_lessons TO anon, authenticated;
GRANT SELECT ON TABLE public.learner_unit_state, public.learner_lesson_state TO authenticated;

CREATE POLICY course_units_select_published ON public.course_units
FOR SELECT TO anon, authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.courses
        WHERE courses.id = course_units.course_id AND courses.published
    )
);

CREATE POLICY course_lessons_select_published ON public.course_lessons
FOR SELECT TO anon, authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.courses
        WHERE courses.id = course_lessons.course_id AND courses.published
    )
);

CREATE POLICY learner_unit_state_select_own ON public.learner_unit_state
FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE POLICY learner_lesson_state_select_own ON public.learner_lesson_state
FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()));

-- No browser-role INSERT, UPDATE, or DELETE grants/policies are intentional.
-- Phase 2/3 controlled operations will create trusted progress evidence.
COMMIT;
