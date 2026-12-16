# People Module

Employees' jobs, departments, shifts, holidays, timecards (clock in and out), contacts and employee attributes. Identity and permissions are the `users` module.

## The rules are the test titles

```bash
# Integration tests: run on every pull request
cd tests && pnpm exec vitest list integration/people
# Unit tests beside the code
cd apps/erp && pnpm exec vitest list app/modules/people
```

- Browser flows: none for this module. Browser tests run in CI only on demand (a `/e2e` comment), not on every pull request, so a rule proven only there can break unseen.
- Most of `tests/integration/people/` tests timesheets. Their code is the projects module's (`saveTimesheetEntry`, `submitTimesheetWeek`), not this one's.
- How shifts become a person's hours, and how a holiday closes work centers: `packages/planning/src/scheduling/people-utils.test.ts`, `packages/planning/src/scheduling/machine-availability.test.ts`.
- What deactivating a user does to their job: `tests/integration/users/deactivate-user.test.ts`.

## Rules no test proves yet

- A holiday save or delete re-plans the company (`createHoliday`, `updateHoliday`, `deleteHoliday`).
- A new or deleted shift re-plans the work centers that run it (`createShift`, `deleteShift`).
- Deleting a shift, an attribute or an attribute category sets it inactive and keeps the row (`deleteShift`, `deleteAttribute`, `deleteAttributeCategory`).
- A job save refuses a location, shift, department or manager of another company, and keeps `employeeShift` in step (`updatePersonJob`, `updateEmployeeJob`).
- A person already clocked in is not clocked in again (`clockInPerson`, `clockInSelf`).

## Where to start reading

- A person's job and the reschedule it triggers: `updatePersonJob` (`people.server.ts`).
- Shifts and the scheduler: `updateShift` (`people.server.ts`).
- Clocking in and out: `clockIn`, `clockOut`, and how a refusal is told from a database error, `timeCardError` (`people.service.ts`). Both write a `timeCardPunch`, then `rebuildTimeCardEntries` pairs punches into `timeCardEntry` by the company business day.
- A ProPunch clock: `getTimeClockDevices` / `updateTimeClockDevice`. Hardware punches that do not match `employeeJob.enrollId` stay unmapped (`getTimeClockPunches`, `applyTimeClockPunchToggle`).
- Weekly hours: `getWeeklyHoursForEmployees` (`people.service.ts`).
- The people directory with its attributes: `getPeople` (`people.server.ts`).

## Domain terms

- User, employee, employee job — `user` is the global identity. `employee` is that user in one company. `employeeJob` is the person's placement: title, location, department, shift, manager, and `enrollId` (the ProPunch id `insertEmployeeJob` / `updateEmployeeJob` store). See `.claude/rules/user-employee-job-relationships.md`.
- Job — in `employeeJob` it is a role in the company. It is not a production `job`.
- Title and role — `employeeJob.title` is free text. `userToCompany.role` says whether the user is an employee, customer or supplier.
- Shift — a schedule at one location: start and end times and a flag per weekday. `employeeShift` is each person's standing shift.
- Holiday — a day the company does not work. The scheduler closes every work center that is not `alwaysOn` and treats every person as absent.
- Timecard — attendance. `timeCardPunch` is the ledger (`createTimeCardPunch`, `updateTimeCardPunch`, `deleteTimeCardPunch`, `getTimeCardPunches`). `rebuildTimeCardEntries` pairs those punches into `timeCardEntry` rows, one segment per company business day, so an open In does not cross midnight. A timesheet is hours charged to a project or job, and belongs to projects. The people list shows a person with a synthetic `@console.internal` email as no login; that account is created in the users module, not here.
- Attribute — a custom field on an employee: category, attribute, then a value per user in `userAttributeValue`.
- Contact — a person at a customer or supplier. Not an employee.

## Never

- Read or write `employeeJob` without both `id` and `companyId`.
- Write a person's job outside `updatePersonJob`: it also reschedules.
- Hard-delete a shift, an attribute or an attribute category.
- Write `userPermission` from here. Permissions come from the employee type, in the `users` module.

## How it connects

- production — shift, holiday and job changes tell the scheduler through `notifyScheduleInputsChanged`.
- resources — a shift belongs to a location; a work center runs on shifts; employees hold abilities.
- projects — timesheets, and the timecard check a DCAA week is submitted against.
- users — identity, employee types and permissions.
- sales, purchasing — contacts belong to customers and suppliers.

## Typecheck

```bash
pnpm exec turbo run typecheck --filter=erp
```

## Design records

- `.claude/rules/user-employee-job-relationships.md`
- Scheduling inputs: `packages/planning/docs/scheduling-data-structures.md`
