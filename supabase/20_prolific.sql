-- Prolific: each task timing says which participant it came from.
-- Run once after 19_guest_reports.sql: SQL Editor → New query → paste → Run.
--
-- To check who finished: Table Editor → task_timings, compare prolific_pid with
-- the submissions in Prolific (or export CSV from both).
alter table public.task_timings
	add column prolific_pid text,
	add column study_id text,
	add column session_id text;

create index task_timings_prolific_pid on public.task_timings (prolific_pid);
