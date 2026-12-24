/* Campus Complaint Tracker — automated tests (node tests/run-tests.js)
   © 2026 Muhammad Talha · CCT-MT-2026-001 */
'use strict';
const Core = require('../js/core.js');
let pass = 0, fail = 0;
function check(id, name, cond) {
  if (cond) { pass++; console.log(`PASS ${id} ${name}`); }
  else { fail++; console.log(`FAIL ${id} ${name}`); }
}
const db = Core.seedData(1766000000000);
const admin = db.users.find(u => u.role === 'admin');
const staff = db.users.find(u => u.id === 'u-staff1');
const staff2 = db.users.find(u => u.id === 'u-staff2');
const student = db.users.find(u => u.id === 'u-student');
const student2 = db.users.find(u => u.id === 'u-student2');
const submitted = db.complaints.find(c => c.id === 'CCT-1003');
const inProgress = db.complaints.find(c => c.id === 'CCT-1001');
const resolved = db.complaints.find(c => c.id === 'CCT-1004');

// TC-01 registration validation
check('TC-01', 'valid registration passes',
  Core.validateRegistration({ name: 'Ali Raza', email: 'ali@nutech.edu.pk', password: 'secret1' }, db.users).length === 0);
check('TC-02', 'duplicate email rejected',
  Core.validateRegistration({ name: 'Ali', email: 'student@nutech.edu.pk', password: 'secret1' }, db.users).length > 0);
check('TC-03', 'short password rejected',
  Core.validateRegistration({ name: 'Ali Raza', email: 'a@b.pk', password: '123' }, db.users).length > 0);
// TC-04 password hashing
check('TC-04', 'password stored hashed, login hash matches',
  student.pass !== 'student123' && student.pass === Core.hashPassword('student123'));
// TC-05 complaint validation
check('TC-05', 'valid complaint passes', Core.validateComplaintInput({
  title: 'Broken tap', description: 'Tap leaks all day long', categoryId: 'cat-plumbing',
  location: 'Block C', priority: 'High' }).length === 0);
check('TC-06', 'empty complaint rejected', Core.validateComplaintInput({
  title: '', description: '', categoryId: '', location: '', priority: '' }).length >= 4);
// State machine
check('TC-07', 'admin can assign submitted complaint',
  Core.canTransition(submitted, 'Assigned', admin).ok);
check('TC-08', 'student cannot assign',
  !Core.canTransition(submitted, 'Assigned', student).ok);
check('TC-09', 'illegal jump Assigned->Resolved rejected',
  !Core.canTransition(db.complaints.find(c => c.id === 'CCT-1002'), 'Resolved', staff2).ok);
check('TC-10', 'assigned staff can resolve in-progress',
  Core.canTransition(inProgress, 'Resolved', staff).ok);
check('TC-11', 'other staff cannot resolve someone else\'s task',
  !Core.canTransition(inProgress, 'Resolved', staff2).ok);
check('TC-12', 'owner student can close resolved complaint',
  Core.canTransition(resolved, 'Closed', student2).ok);
check('TC-13', 'owner student can reopen resolved complaint',
  Core.canTransition(resolved, 'Reopened', student2).ok);
check('TC-14', 'closed complaint has no next actions',
  Core.nextActions(db.complaints.find(c => c.id === 'CCT-1005'), admin).length === 0);
// Role visibility (RLS equivalent)
check('TC-15', 'student sees only own complaints',
  db.complaints.filter(c => Core.canView(c, student)).every(c => c.studentId === student.id) &&
  db.complaints.filter(c => Core.canView(c, student)).length === 5);
check('TC-16', 'staff sees only assigned tasks',
  db.complaints.filter(c => Core.canView(c, staff)).every(c => c.staffId === staff.id));
check('TC-17', 'admin sees all complaints',
  db.complaints.filter(c => Core.canView(c, admin)).length === db.complaints.length);
// Search & filters
check('TC-18', 'search finds complaint by keyword',
  Core.filterComplaints(db.complaints, { query: 'wi-fi' }).length === 1);
check('TC-19', 'status filter works',
  Core.filterComplaints(db.complaints, { status: 'Submitted' }).length === 3);
check('TC-20', 'category + priority filter works',
  Core.filterComplaints(db.complaints, { categoryId: 'cat-electrical', priority: 'High' }).length === 1);
// Dashboard
const stats = Core.dashboardStats(db.complaints, db.users);
check('TC-21', 'dashboard counts are correct',
  stats.total === 10 && stats.unassigned === 3 && stats.open === 8 && stats.resolvedOrClosed === 2);
check('TC-22', 'average resolution time computed', stats.avgResolutionHours === 24);

// SLA
const urgent = db.complaints.find(c => c.id === 'CCT-1007');
check('TC-23', 'urgent SLA target is 8 hours', Core.slaInfo(urgent, 1766000000000).targetHours === 8);
check('TC-24', 'old high-priority complaint is overdue',
  Core.slaInfo(db.complaints.find(c => c.id === 'CCT-1008'), 1766000000000).overdue === true);
check('TC-25', 'urgent resolved after 24h missed its 8h SLA',
  Core.slaInfo(resolved, 1766000000000).met === false &&
  Core.slaInfo(db.complaints.find(c => c.id === 'CCT-1005'), 1766000000000).met === true);
check('TC-26', 'dashboard reports overdue and SLA compliance',
  stats.overdue >= 1 && stats.slaCompliance === 50);

console.log(`\n${pass} passed, ${fail} failed, ${pass + fail} total`);
process.exit(fail ? 1 : 0);
