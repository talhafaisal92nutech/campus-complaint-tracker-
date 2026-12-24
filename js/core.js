/* Campus Complaint & Facility Issue Tracker — core logic
   © 2026 Muhammad Talha · Signature: CCT-MT-2026-001
   Pure functions shared by the browser app and the Node test suite. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CCTCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STATUSES = ['Submitted', 'Assigned', 'In Progress', 'Resolved', 'Closed', 'Reopened', 'Cancelled'];
  var PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];

  /* Service-level targets (hours to resolve), by priority. */
  var SLA_HOURS = { 'Urgent': 8, 'High': 24, 'Medium': 72, 'Low': 168 };

  function slaInfo(complaint, now) {
    now = now || Date.now();
    var target = (SLA_HOURS[complaint.priority] || 72) * 3600000;
    var dueAt = complaint.createdAt + target;
    var done = ['Resolved', 'Closed', 'Cancelled'].indexOf(complaint.status) !== -1;
    var end = complaint.resolvedAt || now;
    var left = dueAt - end;
    return {
      dueAt: dueAt, targetHours: SLA_HOURS[complaint.priority] || 72,
      done: done, overdue: !done && left < 0,
      met: done && complaint.resolvedAt ? complaint.resolvedAt <= dueAt : null,
      hoursLeft: Math.round(left / 360000) / 10,
      state: done ? (complaint.resolvedAt && complaint.resolvedAt <= dueAt ? 'met' : 'closed')
             : left < 0 ? 'overdue' : left < target * 0.25 ? 'due-soon' : 'on-track'
    };
  }

  /* State machine from the presentation (slide 15).
     Every change has exactly one allowed actor role. */
  var TRANSITIONS = {
    'Submitted':   [{ to: 'Assigned',   by: 'admin'   },
                    { to: 'Cancelled',  by: 'student' }],
    'Assigned':    [{ to: 'In Progress', by: 'staff'  },
                    { to: 'Assigned',    by: 'admin'  }],   // reassign
    'In Progress': [{ to: 'Resolved',   by: 'staff'   }],
    'Resolved':    [{ to: 'Closed',     by: 'student' },
                    { to: 'Reopened',   by: 'student' }],
    'Reopened':    [{ to: 'In Progress', by: 'staff'  }],
    'Closed':      [],
    'Cancelled':   []
  };

  function canTransition(complaint, to, user) {
    if (!complaint || !user) return { ok: false, reason: 'Missing complaint or user.' };
    var allowed = TRANSITIONS[complaint.status] || [];
    var rule = null;
    for (var i = 0; i < allowed.length; i++) if (allowed[i].to === to) rule = allowed[i];
    if (!rule) return { ok: false, reason: 'A complaint cannot move from ' + complaint.status + ' to ' + to + '.' };
    if (rule.by !== user.role)
      return { ok: false, reason: 'Only ' + rule.by + ' can move a complaint to ' + to + '.' };
    if (user.role === 'student' && complaint.studentId !== user.id)
      return { ok: false, reason: 'Students can only act on their own complaints.' };
    if (user.role === 'staff' && complaint.staffId !== user.id)
      return { ok: false, reason: 'Staff can only act on complaints assigned to them.' };
    return { ok: true };
  }

  function nextActions(complaint, user) {
    return (TRANSITIONS[complaint.status] || [])
      .filter(function (t) { return canTransition(complaint, t.to, user).ok; })
      .map(function (t) { return t.to; });
  }

  /* Who may see a complaint (row-level-security equivalent). */
  function canView(complaint, user) {
    if (!complaint || !user || !user.active) return false;
    if (user.role === 'admin') return true;
    if (user.role === 'student') return complaint.studentId === user.id;
    if (user.role === 'staff') return complaint.staffId === user.id;
    return false;
  }

  function validateComplaintInput(input) {
    var errors = [];
    if (!input.title || input.title.trim().length < 5) errors.push('Title must be at least 5 characters.');
    if (input.title && input.title.trim().length > 90) errors.push('Title must be 90 characters or less.');
    if (!input.description || input.description.trim().length < 10)
      errors.push('Please describe the problem in at least 10 characters.');
    if (!input.categoryId) errors.push('Please choose a category.');
    if (!input.location || !input.location.trim()) errors.push('Please enter the location (building and room).');
    if (PRIORITIES.indexOf(input.priority) === -1) errors.push('Please choose a priority.');
    return errors;
  }

  function validateRegistration(input, users) {
    var errors = [];
    if (!input.name || input.name.trim().length < 3) errors.push('Please enter your full name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email || '')) errors.push('Please enter a valid email address.');
    if (!input.password || input.password.length < 6) errors.push('Password must be at least 6 characters.');
    var exists = users.some(function (u) { return u.email.toLowerCase() === (input.email || '').toLowerCase(); });
    if (exists) errors.push('An account with this email already exists.');
    return errors;
  }

  /* Small non-cryptographic hash so demo passwords are not stored in plain text.
     A production build would use the auth service (Supabase) hashing instead. */
  function hashPassword(pw) {
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < pw.length; i++) {
      var ch = pw.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return 'h' + (h2 >>> 0).toString(16) + (h1 >>> 0).toString(16);
  }

  function filterComplaints(list, f) {
    f = f || {};
    var q = (f.query || '').trim().toLowerCase();
    return list.filter(function (c) {
      if (f.status && c.status !== f.status) return false;
      if (f.categoryId && c.categoryId !== f.categoryId) return false;
      if (f.priority && c.priority !== f.priority) return false;
      if (f.staffId && c.staffId !== f.staffId) return false;
      if (q) {
        var hay = (c.id + ' ' + c.title + ' ' + c.description + ' ' + c.location).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    }).sort(function (a, b) { return b.createdAt - a.createdAt; });
  }

  function dashboardStats(complaints, users) {
    var byStatus = {}, byCategory = {}, byPriority = {};
    STATUSES.forEach(function (s) { byStatus[s] = 0; });
    complaints.forEach(function (c) {
      byStatus[c.status] = (byStatus[c.status] || 0) + 1;
      byCategory[c.categoryId] = (byCategory[c.categoryId] || 0) + 1;
      byPriority[c.priority] = (byPriority[c.priority] || 0) + 1;
    });
    var open = complaints.filter(function (c) {
      return ['Submitted', 'Assigned', 'In Progress', 'Reopened'].indexOf(c.status) !== -1;
    }).length;
    var resolved = complaints.filter(function (c) { return c.resolvedAt; });
    var avgHours = null;
    if (resolved.length) {
      var total = resolved.reduce(function (s, c) { return s + (c.resolvedAt - c.createdAt); }, 0);
      avgHours = Math.round((total / resolved.length) / 360000) / 10;
    }
    var now = Date.now();
    var overdue = complaints.filter(function (c) { return slaInfo(c, now).overdue; }).length;
    var dueSoon = complaints.filter(function (c) { return slaInfo(c, now).state === 'due-soon'; }).length;
    var slaMet = resolved.filter(function (c) { return slaInfo(c, now).met; }).length;
    return {
      total: complaints.length, open: open,
      unassigned: byStatus['Submitted'] || 0,
      overdue: overdue, dueSoon: dueSoon,
      slaCompliance: resolved.length ? Math.round(slaMet / resolved.length * 100) : null,
      resolvedOrClosed: (byStatus['Resolved'] || 0) + (byStatus['Closed'] || 0),
      byStatus: byStatus, byCategory: byCategory, byPriority: byPriority,
      avgResolutionHours: avgHours,
      students: users.filter(function (u) { return u.role === 'student'; }).length,
      staff: users.filter(function (u) { return u.role === 'staff'; }).length
    };
  }

  function seedData(now) {
    now = now || Date.now();
    var H = 3600000, D = 24 * H;
    var users = [
      { id: 'u-admin',   name: 'Admin Office',    email: 'admin@nutech.edu.pk',   pass: hashPassword('admin123'),   role: 'admin',   dept: 'Administration', active: true },
      { id: 'u-staff1',  name: 'Imran Shahid',    email: 'imran@nutech.edu.pk',   pass: hashPassword('staff123'),   role: 'staff',   dept: 'Electrical',     active: true },
      { id: 'u-staff2',  name: 'Bilal Ahmed',     email: 'bilal@nutech.edu.pk',   pass: hashPassword('staff123'),   role: 'staff',   dept: 'IT Support',     active: true },
      { id: 'u-staff3',  name: 'Rashid Mehmood',  email: 'rashid@nutech.edu.pk',  pass: hashPassword('staff123'),   role: 'staff',   dept: 'Civil Works',    active: true },
      { id: 'u-student', name: 'Muhammad Talha',    email: 'student@nutech.edu.pk', pass: hashPassword('student123'), role: 'student', dept: 'Computer Engineering', active: true },
      { id: 'u-student2',name: 'Ayesha Khan',     email: 'ayesha@nutech.edu.pk',  pass: hashPassword('student123'), role: 'student', dept: 'Computer Engineering', active: true }
    ];
    var categories = [
      { id: 'cat-electrical', name: 'Electrical' },
      { id: 'cat-internet',   name: 'Internet / Wi-Fi' },
      { id: 'cat-plumbing',   name: 'Plumbing' },
      { id: 'cat-furniture',  name: 'Furniture' },
      { id: 'cat-cleaning',   name: 'Cleaning' },
      { id: 'cat-hvac',       name: 'HVAC / Air Conditioning' },
      { id: 'cat-hostel',     name: 'Hostel' },
      { id: 'cat-safety',     name: 'Safety' },
      { id: 'cat-other',      name: 'Other' }
    ];
    function c(id, title, desc, cat, loc, pri, status, student, staff, created, resolved) {
      return { id: id, title: title, description: desc, categoryId: cat, location: loc,
               priority: pri, status: status, studentId: student, staffId: staff || null,
               photo: null, createdAt: created, updatedAt: created, resolvedAt: resolved || null };
    }
    var complaints = [
      c('CCT-1001', 'AC not cooling in Lab 3', 'The air conditioner runs but the room stays warm even after one hour. It was fine last week.', 'cat-hvac', 'Block B, Lab 3', 'High', 'In Progress', 'u-student', 'u-staff1', now - 2 * D),
      c('CCT-1002', 'Wi-Fi keeps disconnecting', 'Wi-Fi drops every few minutes during lectures, especially near the back rows of the hall.', 'cat-internet', 'Block A, Lecture Hall 2', 'Medium', 'Assigned', 'u-student', 'u-staff2', now - 1 * D),
      c('CCT-1003', 'Broken chair in classroom', 'One chair has a cracked back support and is unsafe to sit on. It is in the third row.', 'cat-furniture', 'Block A, Room 204', 'Low', 'Submitted', 'u-student', null, now - 5 * H),
      c('CCT-1004', 'Water leakage near washroom', 'Water is leaking from the pipe joint and the floor stays wet, which is a slipping risk.', 'cat-plumbing', 'Block C, Ground floor', 'Urgent', 'Resolved', 'u-student2', 'u-staff3', now - 4 * D, now - 3 * D),
      c('CCT-1005', 'Projector HDMI port loose', 'The projector picture flickers whenever the HDMI cable is touched. Cable works in other rooms.', 'cat-electrical', 'Block B, Room 110', 'Medium', 'Closed', 'u-student2', 'u-staff1', now - 6 * D, now - 5 * D),
      c('CCT-1006', 'Dustbins not emptied', 'Dustbins on the second floor have not been emptied for two days and the corridor smells.', 'cat-cleaning', 'Block A, 2nd floor corridor', 'Low', 'Submitted', 'u-student2', null, now - 3 * H),
      c('CCT-1007', 'No water in hostel washrooms', 'Water supply stopped in the morning and washrooms on both floors are without water.', 'cat-hostel', 'Boys Hostel, both floors', 'Urgent', 'Submitted', 'u-student', null, now - 2 * H),
      c('CCT-1008', 'Ceiling fan sparking in classroom', 'The ceiling fan makes a sparking sound and the lights flicker when it is switched on.', 'cat-electrical', 'Block A, Room 312', 'High', 'Assigned', 'u-student2', 'u-staff1', now - 3 * D),
      c('CCT-1009', 'Lab PCs have no internet', 'None of the PCs in the computing lab can reach the internet, so the practical cannot start.', 'cat-internet', 'Block B, Computing Lab 1', 'Medium', 'Assigned', 'u-student', 'u-staff2', now - 8 * H),
      c('CCT-1010', 'Broken stair railing', 'The railing on the main staircase is loose and moves when held. Students use these stairs all day.', 'cat-safety', 'Block C, main staircase', 'Urgent', 'In Progress', 'u-student2', 'u-staff3', now - 5 * H)
    ];
    var history = [], comments = [], seq = 1;
    complaints.forEach(function (x) {
      history.push({ id: 'h' + (seq++), complaintId: x.id, actorId: x.studentId,
                     text: 'Complaint submitted', at: x.createdAt });
      if (x.staffId) history.push({ id: 'h' + (seq++), complaintId: x.id, actorId: 'u-admin',
                     text: 'Assigned to staff', at: x.createdAt + H });
      if (x.status === 'In Progress' || x.status === 'Resolved' || x.status === 'Closed')
        history.push({ id: 'h' + (seq++), complaintId: x.id, actorId: x.staffId,
                       text: 'Work started (In Progress)', at: x.createdAt + 3 * H });
      if (x.resolvedAt) history.push({ id: 'h' + (seq++), complaintId: x.id, actorId: x.staffId,
                       text: 'Marked as Resolved', at: x.resolvedAt });
      if (x.status === 'Closed') history.push({ id: 'h' + (seq++), complaintId: x.id, actorId: x.studentId,
                       text: 'Closed by student', at: x.resolvedAt + 2 * H });
    });
    comments.push({ id: 'cm1', complaintId: 'CCT-1001', authorId: 'u-staff1',
                    text: 'Checked the outdoor unit. Gas pressure is low, refill is scheduled for tomorrow morning.', at: now - 20 * H });
    comments.push({ id: 'cm2', complaintId: 'CCT-1001', authorId: 'u-student',
                    text: 'Thank you, please update here once it is done.', at: now - 18 * H });
    var notifications = [
      { id: 'n1', userId: 'u-admin', complaintId: 'CCT-1007', text: 'New urgent complaint CCT-1007: No water in hostel washrooms', at: now - 2 * H, read: false },
      { id: 'n2', userId: 'u-staff1', complaintId: 'CCT-1001', text: 'CCT-1001 is waiting for the AC gas refill update', at: now - 6 * H, read: false },
      { id: 'n3', userId: 'u-student', complaintId: 'CCT-1001', text: 'Staff commented on your complaint CCT-1001', at: now - 20 * H, read: false }
    ];
    return { users: users, categories: categories, complaints: complaints,
             comments: comments, history: history, notifications: notifications, nextId: 1011 };
  }

  return {
    STATUSES: STATUSES, PRIORITIES: PRIORITIES, TRANSITIONS: TRANSITIONS,
    canTransition: canTransition, nextActions: nextActions, canView: canView,
    validateComplaintInput: validateComplaintInput,
    validateRegistration: validateRegistration, SLA_HOURS: SLA_HOURS, slaInfo: slaInfo,
    hashPassword: hashPassword, filterComplaints: filterComplaints,
    dashboardStats: dashboardStats, seedData: seedData
  };
});
