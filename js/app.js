/* Campus Complaint & Facility Issue Tracker — web app
   © 2026 Muhammad Talha · Signature: CCT-MT-2026-001
   Data layer: browser localStorage. Role and state-machine rules live in
   js/core.js so they carry over unchanged to a server-backed build. */
(function () {
  'use strict';
  var Core = window.CCTCore;
  var DB_KEY = 'cct_talha_db_v1', SESSION_KEY = 'cct_talha_session_v1';
  var db = load(), session = loadSession();
  var view = { name: 'dashboard', complaintId: null };
  var filters = { query: '', status: '', categoryId: '', priority: '', sort: 'newest' };
  var authMode = 'login', authError = '', formError = '';

  function load() {
    try {
      var raw = localStorage.getItem(DB_KEY);
      if (raw) { var parsed = JSON.parse(raw); if (!parsed.notifications) parsed.notifications = []; return parsed; }
    } catch (e) { /* fall through to seed */ }
    var seeded = Core.seedData(Date.now());
    localStorage.setItem(DB_KEY, JSON.stringify(seeded));
    return seeded;
  }
  function save() { localStorage.setItem(DB_KEY, JSON.stringify(db)); }
  function loadSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { return null; }
  }
  function me() {
    if (!session) return null;
    var u = db.users.filter(function (x) { return x.id === session.userId; })[0];
    return (u && u.active) ? u : null;
  }
  function userById(id) { return db.users.filter(function (u) { return u.id === id; })[0] || null; }
  function catName(id) {
    var c = db.categories.filter(function (x) { return x.id === id; })[0];
    return c ? c.name : '—';
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function initials(name) {
    return String(name || '?').split(/\s+/).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase();
  }
  function fmtDate(ts) {
    return new Date(ts).toLocaleString('en-GB',
      { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  function ago(ts) {
    var m = Math.round((Date.now() - ts) / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return m + ' min ago';
    var h = Math.round(m / 60);
    if (h < 24) return h + (h === 1 ? ' hour ago' : ' hours ago');
    var d = Math.round(h / 24);
    return d + (d === 1 ? ' day ago' : ' days ago');
  }
  function badge(status) {
    return '<span class="badge b-' + status.replace(/\s/g, '') + '">' + esc(status) + '</span>';
  }
  function priHtml(priority) {
    return '<span class="pri pri-' + priority + '">' + priority + '</span>';
  }
  function slaChip(c) {
    var s = Core.slaInfo(c, Date.now());
    var label;
    if (s.state === 'overdue') label = 'Overdue by ' + Math.abs(s.hoursLeft) + ' h';
    else if (s.state === 'due-soon') label = 'Due in ' + s.hoursLeft + ' h';
    else if (s.state === 'on-track') label = s.hoursLeft >= 48
      ? Math.round(s.hoursLeft / 24) + ' days left' : s.hoursLeft + ' h left';
    else if (s.state === 'met') label = 'Resolved in time';
    else label = c.status;
    return '<span class="sla sla-' + s.state + '" title="Target: resolve within ' +
      s.targetHours + ' hours (' + c.priority + ' priority). Due ' + fmtDate(s.dueAt) + '">' + label + '</span>';
  }
  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg; t.classList.add('show');
    setTimeout(function () { t.classList.remove('show'); }, 3400);
  }
  function logHistory(complaintId, actorId, text) {
    db.history.push({ id: 'h' + Date.now() + Math.floor(Math.random() * 999),
      complaintId: complaintId, actorId: actorId, text: text, at: Date.now() });
  }
  function notify(userId, complaintId, text) {
    if (!userId) return;
    db.notifications.push({ id: 'n' + Date.now() + Math.floor(Math.random() * 999),
      userId: userId, complaintId: complaintId, text: text, at: Date.now(), read: false });
  }
  function notifyAdmins(complaintId, text) {
    db.users.filter(function (u) { return u.role === 'admin' && u.active; })
      .forEach(function (a) { notify(a.id, complaintId, text); });
  }
  function unreadCount(user) {
    return db.notifications.filter(function (n) { return n.userId === user.id && !n.read; }).length;
  }

  var ICONS = {
    dashboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1.3" fill="currentColor"/><circle cx="4" cy="12" r="1.3" fill="currentColor"/><circle cx="4" cy="18" r="1.3" fill="currentColor"/></svg>',
    new: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>',
    categories: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h7l9 9-7 7-9-9z"/><circle cx="8" cy="8" r="1.6" fill="currentColor"/></svg>',
    users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.4 3.4-5 6.5-5s5.7 1.6 6.5 5"/><circle cx="17.5" cy="9" r="2.6"/><path d="M16.5 15.2c2.4.3 4.2 1.8 5 4.3"/></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 9a6 6 0 1 0-12 0c0 6-2.5 7-2.5 7h17S18 15 18 9"/><path d="M10 20a2.2 2.2 0 0 0 4 0"/></svg>'
  };

  /* ---------------- auth ---------------- */
  function renderAuth() {
    var isLogin = authMode === 'login';
    document.getElementById('app').innerHTML =
    '<div class="login-wrap">' +
      '<section class="login-brand">' +
        '<img class="logo" src="assets/logo.svg" alt="Campus Complaint Tracker logo">' +
        '<h1>Every campus problem, fixed on record.</h1>' +
        '<p class="tagline">The NUTECH facility service desk. Report a problem in two minutes, ' +
        'and follow it until the day it is resolved.</p>' +
        '<ul class="brand-points">' +
          '<li><span class="tick">✓</span><div><b>One ticket, full history</b>' +
          '<span>Every assignment, update and comment stays on the complaint record.</span></div></li>' +
          '<li><span class="tick">✓</span><div><b>Clear response targets</b>' +
          '<span>Urgent issues are targeted within 8 hours, high priority within a day.</span></div></li>' +
          '<li><span class="tick">✓</span><div><b>You confirm the fix</b>' +
          '<span>A complaint closes only when the student who reported it says it is done.</span></div></li>' +
        '</ul>' +
        '<p class="brand-foot">National University of Technology, Islamabad · Facility Services</p>' +
      '</section>' +
      '<section class="login-side"><div class="login-card">' +
        '<div class="mini-brand"><img src="assets/logo.svg" alt="">' +
        '<b>Campus Complaint &amp;<br>Facility Issue Tracker</b></div>' +
        '<h2>' + (isLogin ? 'Welcome back' : 'Create your account') + '</h2>' +
        '<p class="sub2">' + (isLogin ? 'Log in with your university email to continue.'
          : 'Students register with their university email. Staff accounts are created by the admin office.') + '</p>' +
        (authError ? '<div class="error-box">' + esc(authError) + '</div>' : '') +
        '<form id="auth-form">' +
        (isLogin ? '' :
          '<div class="field"><label for="f-name">Full name</label>' +
          '<input id="f-name" required autocomplete="name" placeholder="e.g. Muhammad Talha"></div>' +
          '<div class="field"><label for="f-dept">Class / department</label>' +
          '<input id="f-dept" placeholder="e.g. Computer Engineering"></div>') +
        '<div class="field"><label for="f-email">University email</label>' +
        '<input id="f-email" type="email" required autocomplete="email" placeholder="you@nutech.edu.pk"></div>' +
        '<div class="field"><label for="f-pass">Password</label>' +
        '<input id="f-pass" type="password" required autocomplete="' +
          (isLogin ? 'current-password' : 'new-password') + '"></div>' +
        '<button class="btn block" type="submit">' + (isLogin ? 'Log in' : 'Create student account') + '</button>' +
        '</form>' +
        '<p style="text-align:center;margin-top:16px">' +
          (isLogin ? 'New student? <a href="#" id="to-register">Create an account</a>'
                   : 'Already registered? <a href="#" id="to-login">Log in</a>') + '</p>' +
        (isLogin ?
        '<div class="quick-box"><h4>Campus accounts — quick access</h4>' +
          quickRow('Student', 'student@nutech.edu.pk', 'student123') +
          quickRow('Maintenance staff', 'imran@nutech.edu.pk', 'staff123') +
          quickRow('Admin office', 'admin@nutech.edu.pk', 'admin123') +
        '</div>' : '') +
      '</div></section></div>';
    function quickRow(label, email, pass) {
      return '<div class="row"><span>' + label + '<br><small style="color:var(--muted)">' + email +
        '</small></span><button type="button" data-demo="' + email + '|' + pass + '">Fill in</button></div>';
    }

    document.getElementById('auth-form').addEventListener('submit', function (ev) {
      ev.preventDefault(); authError = '';
      var email = document.getElementById('f-email').value.trim();
      var pass = document.getElementById('f-pass').value;
      if (isLogin) {
        var u = db.users.filter(function (x) {
          return x.email.toLowerCase() === email.toLowerCase() &&
                 x.pass === Core.hashPassword(pass);
        })[0];
        if (!u) { authError = 'Email or password is incorrect.'; return renderAuth(); }
        if (!u.active) { authError = 'This account has been deactivated. Please contact the admin office.'; return renderAuth(); }
        session = { userId: u.id };
        localStorage.setItem(SESSION_KEY, JSON.stringify(session));
        view = { name: 'dashboard', complaintId: null };
        render(); toast('Welcome back, ' + u.name + '.');
      } else {
        var input = { name: document.getElementById('f-name').value,
                      email: email, password: pass };
        var errors = Core.validateRegistration(input, db.users);
        if (errors.length) { authError = errors.join(' '); return renderAuth(); }
        var nu = { id: 'u' + Date.now(), name: input.name.trim(), email: email,
                   pass: Core.hashPassword(pass), role: 'student',
                   dept: document.getElementById('f-dept').value.trim() || 'Student', active: true };
        db.users.push(nu); save();
        session = { userId: nu.id };
        localStorage.setItem(SESSION_KEY, JSON.stringify(session));
        view = { name: 'dashboard', complaintId: null };
        render(); toast('Account created. Welcome, ' + nu.name + '.');
      }
    });
    var link = document.getElementById(isLogin ? 'to-register' : 'to-login');
    if (link) link.addEventListener('click', function (ev) {
      ev.preventDefault(); authMode = isLogin ? 'register' : 'login'; authError = ''; renderAuth();
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-demo]'), function (b) {
      b.addEventListener('click', function () {
        var parts = b.getAttribute('data-demo').split('|');
        document.getElementById('f-email').value = parts[0];
        document.getElementById('f-pass').value = parts[1];
        document.getElementById('f-pass').focus();
      });
    });
  }

  /* ---------------- shell ---------------- */
  function navItems(user) {
    var items = [['dashboard', 'Dashboard']];
    if (user.role === 'student') items.push(['list', 'My Complaints'], ['new', 'Report a Problem']);
    if (user.role === 'staff') items.push(['list', 'My Tasks']);
    if (user.role === 'admin') items.push(['list', 'All Complaints'], ['categories', 'Categories'], ['users', 'Users']);
    items.push(['notifications', 'Notifications']);
    return items;
  }
  function visibleComplaints(user) {
    return db.complaints.filter(function (c) { return Core.canView(c, user); });
  }
  function render() {
    var user = me();
    if (!user) return renderAuth();
    var unread = unreadCount(user);
    var waiting = user.role === 'admin'
      ? db.complaints.filter(function (c) { return c.status === 'Submitted'; }).length : 0;
    var nav = navItems(user).map(function (n) {
      var active = (view.name === n[0] || (view.name === 'detail' && n[0] === 'list')) ? ' class="active"' : '';
      var count = '';
      if (n[0] === 'notifications' && unread) count = '<span class="count">' + unread + '</span>';
      if (n[0] === 'list' && waiting) count = '<span class="count">' + waiting + '</span>';
      return '<button data-nav="' + n[0] + '"' + active + '>' + (ICONS[n[0]] || ICONS.list) + n[1] + count + '</button>';
    }).join('');
    var today = new Date().toLocaleDateString('en-GB',
      { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    document.getElementById('app').innerHTML =
      '<div class="shell"><aside class="sidebar">' +
        '<div class="brand"><img src="assets/logo.svg" alt="">' +
        '<div><b>Campus Complaint Tracker</b><span>NUTECH · Facility Services</span></div></div>' +
        '<nav class="nav">' + nav + '</nav><div class="spacer"></div>' +
        '<div class="who"><div class="avatar-row"><span class="avatar">' + initials(user.name) + '</span>' +
        '<div><b>' + esc(user.name) + '</b><small>' + esc(user.email) + '</small></div></div>' +
        '<span class="role">' + esc(user.role) + '</span>' +
        '<span class="dept">' + esc(user.dept || '') + '</span>' +
        '<div style="margin-top:12px"><button class="btn secondary small" id="logout">Log out</button></div></div>' +
      '</aside><main class="main">' +
        '<div class="topbar"><span class="date">' + today + '</span>' +
        '<button class="bell" id="bell" aria-label="Notifications">' + ICONS.bell +
        (unread ? '<span class="dot">' + unread + '</span>' : '') + '</button></div>' +
        '<div id="main"></div></main></div>';
    Array.prototype.forEach.call(document.querySelectorAll('[data-nav]'), function (b) {
      b.addEventListener('click', function () {
        view = { name: b.getAttribute('data-nav'), complaintId: null }; formError = ''; render();
      });
    });
    document.getElementById('bell').addEventListener('click', function () {
      view = { name: 'notifications', complaintId: null }; render();
    });
    document.getElementById('logout').addEventListener('click', function () {
      session = null; localStorage.removeItem(SESSION_KEY); authMode = 'login'; renderAuth();
    });
    if (view.name === 'dashboard') renderDashboard(user);
    else if (view.name === 'list') renderList(user);
    else if (view.name === 'new') renderNew(user);
    else if (view.name === 'detail') renderDetail(user);
    else if (view.name === 'categories') renderCategories(user);
    else if (view.name === 'users') renderUsers(user);
    else if (view.name === 'notifications') renderNotifications(user);
  }

  /* ---------------- dashboard ---------------- */
  function stat(num, lbl, cls, note) {
    return '<div class="stat ' + cls + '"><div class="num">' + num + '</div><div class="lbl">' + lbl +
      '</div>' + (note ? '<div class="note">' + note + '</div>' : '') + '</div>';
  }
  function renderDashboard(user) {
    var mine = visibleComplaints(user);
    var scope = user.role === 'admin' ? db.complaints : mine;
    var stats = Core.dashboardStats(scope, db.users);
    var title = user.role === 'admin' ? 'Admin Dashboard'
              : user.role === 'staff' ? 'Staff Dashboard' : 'My Dashboard';
    var recent = Core.filterComplaints(mine, {}).slice(0, 5);
    var maxStatus = Math.max.apply(null, Core.STATUSES.map(function (s) { return stats.byStatus[s] || 0; }).concat([1]));
    var bars = Core.STATUSES.map(function (s) {
      var v = stats.byStatus[s] || 0;
      return '<div class="bar-row"><span class="name">' + s + '</span>' +
        '<span class="bar-track"><span class="bar-fill" style="display:block;width:' +
        Math.round(v / maxStatus * 100) + '%"></span></span><span class="val">' + v + '</span></div>';
    }).join('');
    var catCounts = db.categories.map(function (cat) {
      return { name: cat.name, n: stats.byCategory[cat.id] || 0 };
    }).sort(function (a, b) { return b.n - a.n; });
    var maxCat = Math.max.apply(null, catCounts.map(function (c) { return c.n; }).concat([1]));
    var catBars = catCounts.map(function (c) {
      return '<div class="bar-row"><span class="name">' + esc(c.name) + '</span>' +
        '<span class="bar-track"><span class="bar-fill amber" style="display:block;width:' +
        Math.round(c.n / maxCat * 100) + '%"></span></span><span class="val">' + c.n + '</span></div>';
    }).join('');

    var attention = scope.filter(function (c) {
      var s = Core.slaInfo(c, Date.now());
      return s.overdue || s.state === 'due-soon' || c.status === 'Submitted';
    }).sort(function (a, b) { return a.createdAt - b.createdAt; }).slice(0, 5);
    var attentionHtml = attention.length
      ? '<div class="panel attention"><h3>Needs attention</h3><ul>' + attention.map(function (c) {
          return '<li><a href="#" data-open="' + c.id + '"><b>' + c.id + '</b> — ' + esc(c.title) + '</a> ' +
            slaChip(c) + ' <small style="color:var(--muted)">' + esc(c.location) + ' · ' + ago(c.createdAt) + '</small></li>';
        }).join('') + '</ul></div>'
      : '<div class="panel attention ok"><h3>All clear</h3>' +
        '<p style="margin:0;color:var(--muted)">Nothing is overdue or waiting for assignment right now.</p></div>';

    document.getElementById('main').innerHTML =
      '<h1>' + title + '</h1><p class="sub">Welcome back, ' + esc(user.name) +
        '. Here is the current state of campus facility complaints.</p>' +
      '<div class="stats">' +
        stat(stats.total, user.role === 'admin' ? 'Total complaints' : 'My complaints', '') +
        stat(stats.open, 'Open right now', 'warn') +
        stat(stats.unassigned, 'Waiting for assignment', stats.unassigned ? 'bad' : 'good') +
        stat(stats.overdue, 'Overdue (past target)', stats.overdue ? 'bad' : 'good') +
        (stats.slaCompliance != null ? stat(stats.slaCompliance + '%', 'Resolved within target',
          stats.slaCompliance >= 80 ? 'good' : 'warn') : '') +
        (stats.avgResolutionHours != null ? stat(stats.avgResolutionHours + ' h', 'Average resolution time', '') : '') +
        (user.role === 'admin' ? stat(stats.students + ' / ' + stats.staff, 'Students / staff', '') : '') +
      '</div>' + attentionHtml +
      '<div class="grid2"><div class="panel"><h3>Complaints by status</h3>' + bars + '</div>' +
      '<div class="panel"><h3>Complaints by category</h3>' + catBars + '</div></div>' +
      '<div class="panel"><div class="panel-head"><h3>Recent complaints</h3>' +
      (user.role === 'student' ? '<button class="btn small" data-goto="new">+ Report a problem</button>' : '') +
      '</div>' + complaintTable(recent, user) + '</div>';
    bindRows();
    Array.prototype.forEach.call(document.querySelectorAll('[data-goto]'), function (b) {
      b.addEventListener('click', function () {
        view = { name: b.getAttribute('data-goto'), complaintId: null }; render();
      });
    });
  }

  /* ---------------- list + filters ---------------- */
  function emptyState(title, text, cta) {
    return '<div class="empty"><img src="assets/logo.svg" alt=""><b>' + title + '</b>' + text +
      (cta ? '<div style="margin-top:14px">' + cta + '</div>' : '') + '</div>';
  }
  function complaintTable(list, user) {
    if (!list.length) return emptyState('No complaints here',
      user.role === 'student'
        ? 'When you report a campus problem, it will appear here with its live status.'
        : 'Nothing matches the current filters. Try clearing the search.',
      user.role === 'student' ? '<button class="btn small" data-goto="new">Report a problem</button>' : '');
    var rows = list.map(function (c) {
      var staff = c.staffId ? userById(c.staffId) : null;
      return '<tr class="rowlink" data-open="' + c.id + '"><td><b>' + c.id + '</b><br><small>' + ago(c.createdAt) + '</small></td>' +
        '<td><b>' + esc(c.title) + '</b><br><small>' + esc(c.location) + '</small></td>' +
        '<td>' + esc(catName(c.categoryId)) + '</td>' +
        '<td>' + priHtml(c.priority) + '</td>' +
        '<td>' + badge(c.status) + '</td>' +
        '<td>' + slaChip(c) + '</td>' +
        '<td>' + (staff ? esc(staff.name) : '<i style="color:var(--muted)">Not assigned</i>') + '</td></tr>';
    }).join('');
    return '<div class="table-wrap"><table><thead><tr><th>ID</th><th>Complaint</th><th>Category</th>' +
      '<th>Priority</th><th>Status</th><th>Target</th><th>Assigned to</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>';
  }
  function bindRows() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-open]'), function (r) {
      r.addEventListener('click', function (ev) {
        ev.preventDefault();
        view = { name: 'detail', complaintId: r.getAttribute('data-open') }; render();
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-goto]'), function (b) {
      b.addEventListener('click', function () {
        view = { name: b.getAttribute('data-goto'), complaintId: null }; render();
      });
    });
  }
  function sortList(list) {
    var priRank = { Urgent: 0, High: 1, Medium: 2, Low: 3 };
    var arr = list.slice();
    if (filters.sort === 'oldest') arr.sort(function (a, b) { return a.createdAt - b.createdAt; });
    else if (filters.sort === 'priority') arr.sort(function (a, b) {
      return priRank[a.priority] - priRank[b.priority] || a.createdAt - b.createdAt; });
    else if (filters.sort === 'sla') arr.sort(function (a, b) {
      return Core.slaInfo(a).dueAt - Core.slaInfo(b).dueAt; });
    return arr;
  }
  function renderList(user) {
    var title = user.role === 'student' ? 'My Complaints'
              : user.role === 'staff' ? 'My Tasks' : 'All Complaints';
    var list = sortList(Core.filterComplaints(visibleComplaints(user), filters));
    function opts(values, current, allLabel) {
      return '<option value="">' + allLabel + '</option>' + values.map(function (v) {
        var val = typeof v === 'string' ? v : v.id, label = typeof v === 'string' ? v : v.name;
        return '<option value="' + esc(val) + '"' + (current === val ? ' selected' : '') + '>' + esc(label) + '</option>';
      }).join('');
    }
    var chips = [''].concat(Core.STATUSES).map(function (s) {
      var label = s || 'All';
      var n = s ? visibleComplaints(user).filter(function (c) { return c.status === s; }).length
                : visibleComplaints(user).length;
      return '<button class="chip' + (filters.status === s ? ' on' : '') + '" data-chip="' + esc(s) + '">' +
        label + ' · ' + n + '</button>';
    }).join('');
    var hasFilters = filters.query || filters.status || filters.categoryId || filters.priority;
    document.getElementById('main').innerHTML =
      '<div class="panel-head"><div><h1>' + title + '</h1>' +
      '<p class="sub" style="margin-bottom:14px">' + list.length + ' complaint(s). Click a row to open it.</p></div>' +
      (user.role === 'student' ? '<button class="btn" data-goto="new">+ Report a problem</button>' : '') + '</div>' +
      '<div class="chips">' + chips + '</div>' +
      '<div class="filters">' +
        '<input type="search" id="flt-q" placeholder="Search by ID, title, description or location…" value="' + esc(filters.query) + '">' +
        '<select id="flt-cat">' + opts(db.categories, filters.categoryId, 'All categories') + '</select>' +
        '<select id="flt-pri">' + opts(Core.PRIORITIES, filters.priority, 'All priorities') + '</select>' +
        '<select id="flt-sort">' +
          [['newest', 'Newest first'], ['oldest', 'Oldest first'], ['priority', 'Highest priority'], ['sla', 'Due soonest']]
          .map(function (o) {
            return '<option value="' + o[0] + '"' + (filters.sort === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
          }).join('') + '</select>' +
        (hasFilters ? '<button class="btn secondary" id="flt-clear">Clear filters</button>' : '') +
      '</div><div class="panel">' + complaintTable(list, user) + '</div>';
    function bind(id, key) {
      var el = document.getElementById(id);
      el.addEventListener('input', function () { filters[key] = el.value; renderList(user);
        var again = document.getElementById(id); again.focus();
        if (again.setSelectionRange && key === 'query')
          again.setSelectionRange(again.value.length, again.value.length); });
    }
    bind('flt-q', 'query'); bind('flt-cat', 'categoryId');
    bind('flt-pri', 'priority'); bind('flt-sort', 'sort');
    Array.prototype.forEach.call(document.querySelectorAll('[data-chip]'), function (b) {
      b.addEventListener('click', function () { filters.status = b.getAttribute('data-chip'); renderList(user); });
    });
    var clear = document.getElementById('flt-clear');
    if (clear) clear.addEventListener('click', function () {
      filters = { query: '', status: '', categoryId: '', priority: '', sort: 'newest' }; renderList(user);
    });
    bindRows();
  }

  /* ---------------- new complaint ---------------- */
  function renderNew(user) {
    var locations = ['Block A', 'Block B', 'Block C', 'Boys Hostel', 'Girls Hostel',
      'Main Library', 'Cafeteria', 'Sports Complex', 'Parking Area'];
    document.getElementById('main').innerHTML =
      '<h1>Report a Problem</h1><p class="sub">Two minutes is all it takes. You will get a complaint ID, ' +
      'a response target, and updates at every step.</p>' +
      '<div class="grid2" style="grid-template-columns:1.6fr 1fr;align-items:start">' +
      '<div class="panel">' +
      (formError ? '<div class="error-box">' + esc(formError) + '</div>' : '') +
      '<form id="new-form">' +
        '<div class="field"><label for="n-title">Title</label>' +
        '<input id="n-title" placeholder="e.g. AC not cooling in Lab 3" maxlength="90" required>' +
        '<div class="hint">Short and specific — what is wrong, and where.</div></div>' +
        '<div class="field"><label for="n-cat">Category</label><select id="n-cat">' +
          db.categories.map(function (c) { return '<option value="' + c.id + '">' + esc(c.name) + '</option>'; }).join('') +
        '</select></div>' +
        '<div class="field"><label>Priority — and our response target</label><div class="pri-cards">' +
          Core.PRIORITIES.slice().reverse().map(function (p) {
            return '<label class="pri-card"><input type="radio" name="n-pri" value="' + p + '"' +
              (p === 'Medium' ? ' checked' : '') + '>' + priHtml(p) +
              '<small>Resolve within ' + (Core.SLA_HOURS[p] >= 48
                ? Math.round(Core.SLA_HOURS[p] / 24) + ' days' : Core.SLA_HOURS[p] + ' hours') + '</small></label>';
          }).join('') + '</div></div>' +
        '<div class="field"><label for="n-loc">Location (building and room)</label>' +
        '<input id="n-loc" list="loc-list" placeholder="e.g. Block B, Lab 3" required>' +
        '<datalist id="loc-list">' + locations.map(function (l) { return '<option value="' + l + '">'; }).join('') +
        '</datalist></div>' +
        '<div class="field"><label for="n-desc">What is the problem?</label>' +
        '<textarea id="n-desc" placeholder="Describe what is wrong, since when, and how it affects you." required></textarea>' +
        '<div class="hint"><span id="desc-count">0</span> characters · at least 10 needed</div></div>' +
        '<div class="field"><label for="n-photo">Photo (optional, one image)</label>' +
        '<input id="n-photo" type="file" accept="image/*"><div id="photo-preview"></div></div>' +
        '<button class="btn" type="submit">Submit complaint</button>' +
      '</form></div>' +
      '<div class="tips"><h3>Before you submit</h3><ul>' +
        '<li>One problem per complaint, so it reaches the right team.</li>' +
        '<li>Add the exact room or floor — staff find it faster.</li>' +
        '<li>A photo of the problem helps more than a long description.</li>' +
        '<li>Choose <b>Urgent</b> only for safety risks or a facility that is completely unusable.</li>' +
        '<li>You will be notified here when staff are assigned and when it is resolved.</li>' +
      '</ul></div></div>';
    var photoData = null;
    document.getElementById('n-desc').addEventListener('input', function (ev) {
      document.getElementById('desc-count').textContent = ev.target.value.trim().length;
    });
    document.getElementById('n-photo').addEventListener('change', function (ev) {
      var file = ev.target.files[0]; photoData = null;
      if (!file) return;
      if (file.size > 1500000) { toast('Photo is too large (max 1.5 MB). It will not be attached.'); return; }
      var reader = new FileReader();
      reader.onload = function () {
        photoData = reader.result;
        document.getElementById('photo-preview').innerHTML =
          '<img class="photo" src="' + photoData + '" alt="Complaint photo preview">';
      };
      reader.readAsDataURL(file);
    });
    document.getElementById('new-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var pri = document.querySelector('input[name="n-pri"]:checked');
      var input = {
        title: document.getElementById('n-title').value,
        description: document.getElementById('n-desc').value,
        categoryId: document.getElementById('n-cat').value,
        location: document.getElementById('n-loc').value,
        priority: pri ? pri.value : 'Medium'
      };
      var errors = Core.validateComplaintInput(input);
      if (errors.length) { formError = errors.join(' '); return renderNew(user); }
      formError = '';
      var id = 'CCT-' + (db.nextId++);
      db.complaints.push({
        id: id, title: input.title.trim(), description: input.description.trim(),
        categoryId: input.categoryId, location: input.location.trim(),
        priority: input.priority, status: 'Submitted', studentId: user.id,
        staffId: null, photo: photoData, createdAt: Date.now(),
        updatedAt: Date.now(), resolvedAt: null
      });
      logHistory(id, user.id, 'Complaint submitted');
      notifyAdmins(id, 'New ' + input.priority.toLowerCase() + ' complaint ' + id + ': ' + input.title.trim());
      save();
      view = { name: 'detail', complaintId: id }; render();
      toast('Complaint ' + id + ' submitted. The admin office will assign it to staff.');
    });
  }

  /* ---------------- detail ---------------- */
  function stepper(c) {
    var steps = ['Submitted', 'Assigned', 'In Progress', 'Resolved', 'Closed'];
    var idx = steps.indexOf(c.status);
    if (c.status === 'Reopened') idx = 2;
    if (c.status === 'Cancelled')
      return '<p class="sub" style="margin:14px 0 0">This complaint was cancelled by the student.</p>';
    return '<div class="stepper">' + steps.map(function (s, i) {
      var cls = i < idx || c.status === 'Closed' ? 'done' : i === idx ? 'now' : '';
      var mark = cls === 'done' ? '✓' : (i + 1);
      return '<div class="step ' + cls + '"><div class="ball">' + mark + '</div>' +
        '<div class="sname">' + s + '</div></div>';
    }).join('') + '</div>' +
    (c.status === 'Reopened' ? '<p class="sub" style="margin:8px 0 0;color:var(--red)">' +
      'Reopened by the student — the problem is still there.</p>' : '');
  }
  function renderDetail(user) {
    var c = db.complaints.filter(function (x) { return x.id === view.complaintId; })[0];
    if (!c || !Core.canView(c, user)) {
      document.getElementById('main').innerHTML =
        '<h1>Not available</h1><p class="sub">This complaint does not exist or you do not have access to it.</p>';
      return;
    }
    var student = userById(c.studentId), staff = c.staffId ? userById(c.staffId) : null;
    var sla = Core.slaInfo(c, Date.now());
    var actions = Core.nextActions(c, user);
    var actionHtml = '';
    actions.forEach(function (to) {
      if (to === 'Assigned') return;
      var label = { 'In Progress': c.status === 'Reopened' ? 'Start work again' : 'Start work',
                    'Resolved': 'Mark as resolved', 'Closed': 'Confirm fixed — close',
                    'Reopened': 'Not fixed — reopen', 'Cancelled': 'Cancel complaint' }[to] || to;
      actionHtml += '<button class="btn' + (to === 'Cancelled' || to === 'Reopened' ? ' danger' : '') +
        '" data-action="' + to + '">' + label + '</button>';
    });
    var assignHtml = '';
    if (user.role === 'admin' && (c.status === 'Submitted' || c.status === 'Assigned')) {
      var staffList = db.users.filter(function (u) { return u.role === 'staff' && u.active; });
      assignHtml = '<div class="panel"><h3>' + (c.staffId ? 'Reassign' : 'Assign') + ' to staff</h3>' +
        '<div class="filters"><select id="assign-staff">' + staffList.map(function (s) {
          var load = db.complaints.filter(function (x) {
            return x.staffId === s.id && ['Assigned', 'In Progress', 'Reopened'].indexOf(x.status) !== -1;
          }).length;
          return '<option value="' + s.id + '"' + (c.staffId === s.id ? ' selected' : '') + '>' +
            esc(s.name) + ' — ' + esc(s.dept) + ' (' + load + ' open task' + (load === 1 ? '' : 's') + ')</option>';
        }).join('') + '</select>' +
        '<button class="btn" id="assign-btn">' + (c.staffId ? 'Reassign' : 'Assign') + '</button></div></div>';
    }
    var comments = db.comments.filter(function (x) { return x.complaintId === c.id; })
      .sort(function (a, b) { return a.at - b.at; });
    var history = db.history.filter(function (x) { return x.complaintId === c.id; })
      .sort(function (a, b) { return a.at - b.at; });
    document.getElementById('main').innerHTML =
      '<p><a href="#" id="back">← Back to list</a></p>' +
      '<div class="panel"><div class="detail-head"><div><h1>' + esc(c.title) + '</h1>' +
        '<p class="sub" style="margin:0">' + c.id + ' · ' + esc(catName(c.categoryId)) + ' · ' + ago(c.createdAt) + '</p></div>' +
        '<div>' + badge(c.status) + ' ' + slaChip(c) + '</div></div>' +
        stepper(c) +
        '<p style="margin-top:16px">' + esc(c.description) + '</p>' +
        (c.photo ? '<img class="photo" src="' + c.photo + '" alt="Photo attached to complaint">' : '') +
        '<div class="meta-grid">' +
          meta('Location', esc(c.location)) +
          meta('Priority', priHtml(c.priority)) +
          meta('Reported by', esc(student ? student.name : '—') + '<br><small>' + fmtDate(c.createdAt) + '</small>') +
          meta('Assigned to', staff ? esc(staff.name) + '<br><small>' + esc(staff.dept) + '</small>' : 'Not assigned yet') +
          meta('Response target', 'Resolve within ' + sla.targetHours + ' h<br><small>Due ' + fmtDate(sla.dueAt) + '</small>') +
          (c.resolvedAt ? meta('Resolved', fmtDate(c.resolvedAt)) : '') +
        '</div>' +
        (actionHtml ? '<div class="actions">' + actionHtml + '</div>' : '') +
      '</div>' + assignHtml +
      '<div class="grid2">' +
        '<div class="panel"><h3>Comments</h3>' +
          (comments.length ? comments.map(function (cm) {
            var a = userById(cm.authorId);
            return '<div class="comment"><span class="avatar sm">' + initials(a ? a.name : '?') + '</span>' +
              '<div><div class="who"><b>' + esc(a ? a.name : '—') + '</b> (' +
              esc(a ? a.role : '') + ') · ' + ago(cm.at) + '</div>' + esc(cm.text) + '</div></div>';
          }).join('') : '<p class="sub">No comments yet. Updates from staff will appear here.</p>') +
          '<form id="comment-form"><div class="field">' +
          '<textarea id="comment-text" placeholder="Write an update or a question…" required></textarea></div>' +
          '<button class="btn small" type="submit">Add comment</button></form></div>' +
        '<div class="panel"><h3>History</h3><ul class="timeline">' +
          history.map(function (h) {
            var a = userById(h.actorId);
            return '<li>' + esc(h.text) + '<br><span class="when">' +
              esc(a ? a.name : '—') + ' · ' + fmtDate(h.at) + '</span></li>';
          }).join('') + '</ul></div>' +
      '</div>';
    function meta(k, v) { return '<div><div class="k">' + k + '</div><div class="v">' + v + '</div></div>'; }

    document.getElementById('back').addEventListener('click', function (ev) {
      ev.preventDefault(); view = { name: 'list', complaintId: null }; render();
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-action]'), function (b) {
      b.addEventListener('click', function () { transition(c, b.getAttribute('data-action'), user); });
    });
    var assignBtn = document.getElementById('assign-btn');
    if (assignBtn) assignBtn.addEventListener('click', function () {
      var staffId = document.getElementById('assign-staff').value;
      var check = Core.canTransition(c, 'Assigned', user);
      if (!check.ok) return toast(check.reason);
      c.staffId = staffId; c.status = 'Assigned'; c.updatedAt = Date.now();
      logHistory(c.id, user.id, 'Assigned to ' + userById(staffId).name);
      notify(staffId, c.id, 'You were assigned complaint ' + c.id + ': ' + c.title);
      notify(c.studentId, c.id, 'Your complaint ' + c.id + ' was assigned to ' + userById(staffId).name);
      save(); render(); toast(c.id + ' assigned to ' + userById(staffId).name + '.');
    });
    document.getElementById('comment-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var text = document.getElementById('comment-text').value.trim();
      if (!text) return;
      db.comments.push({ id: 'cm' + Date.now(), complaintId: c.id,
                         authorId: user.id, text: text, at: Date.now() });
      [c.studentId, c.staffId].forEach(function (uid) {
        if (uid && uid !== user.id)
          notify(uid, c.id, user.name + ' commented on complaint ' + c.id);
      });
      if (user.role !== 'admin') notifyAdmins(c.id, user.name + ' commented on complaint ' + c.id);
      save(); render(); toast('Comment added.');
    });
  }
  function transition(c, to, user) {
    var check = Core.canTransition(c, to, user);
    if (!check.ok) return toast(check.reason);
    var from = c.status;
    c.status = to; c.updatedAt = Date.now();
    if (to === 'Resolved') c.resolvedAt = Date.now();
    if (to === 'Reopened') c.resolvedAt = null;
    logHistory(c.id, user.id, 'Status changed: ' + from + ' → ' + to);
    var msg = 'Complaint ' + c.id + ' is now ' + to + ': ' + c.title;
    [c.studentId, c.staffId].forEach(function (uid) {
      if (uid && uid !== user.id) notify(uid, c.id, msg);
    });
    if (user.role !== 'admin') notifyAdmins(c.id, msg);
    save(); render();
    toast(c.id + ' is now ' + to + '.');
  }

  /* ---------------- notifications ---------------- */
  function renderNotifications(user) {
    var mine = db.notifications.filter(function (n) { return n.userId === user.id; })
      .sort(function (a, b) { return b.at - a.at; });
    document.getElementById('main').innerHTML =
      '<div class="panel-head"><div><h1>Notifications</h1>' +
      '<p class="sub" style="margin-bottom:14px">Updates on complaints you reported, work on, or manage.</p></div>' +
      (mine.some(function (n) { return !n.read; })
        ? '<button class="btn secondary small" id="read-all">Mark all as read</button>' : '') + '</div>' +
      '<div class="panel">' +
      (mine.length ? mine.map(function (n) {
        return '<div class="notif' + (n.read ? ' read' : '') + '" data-notif="' + n.id + '">' +
          '<span class="unread-dot"></span><div>' + esc(n.text) +
          '<small>' + fmtDate(n.at) + ' · ' + ago(n.at) + '</small></div></div>';
      }).join('') : emptyState('No notifications yet',
        'When a complaint is assigned, commented on, or resolved, you will see it here.')) +
      '</div>';
    var readAll = document.getElementById('read-all');
    if (readAll) readAll.addEventListener('click', function () {
      mine.forEach(function (n) { n.read = true; }); save(); render();
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-notif]'), function (el) {
      el.addEventListener('click', function () {
        var n = db.notifications.filter(function (x) { return x.id === el.getAttribute('data-notif'); })[0];
        if (!n) return;
        n.read = true; save();
        var c = db.complaints.filter(function (x) { return x.id === n.complaintId; })[0];
        if (c && Core.canView(c, user)) view = { name: 'detail', complaintId: c.id };
        render();
      });
    });
  }

  /* ---------------- admin: categories & users ---------------- */
  function renderCategories(user) {
    var rows = db.categories.map(function (cat) {
      var count = db.complaints.filter(function (c) { return c.categoryId === cat.id; }).length;
      var open = db.complaints.filter(function (c) {
        return c.categoryId === cat.id &&
          ['Submitted', 'Assigned', 'In Progress', 'Reopened'].indexOf(c.status) !== -1;
      }).length;
      return '<tr><td><b>' + esc(cat.name) + '</b></td><td>' + count + '</td><td>' + open + '</td>' +
        '<td><button class="btn secondary small" data-rename="' + cat.id + '">Rename</button> ' +
        '<button class="btn danger small" data-delcat="' + cat.id + '">Delete</button></td></tr>';
    }).join('');
    document.getElementById('main').innerHTML =
      '<h1>Categories</h1><p class="sub">Complaint categories students can choose from when reporting a problem.</p>' +
      '<div class="panel"><form id="cat-form"><div class="filters">' +
      '<input id="cat-name" placeholder="New category name, e.g. Transport" required>' +
      '<button class="btn" type="submit">Add category</button></div></form>' +
      '<div class="table-wrap"><table><thead><tr><th>Category</th><th>Total</th><th>Open</th><th></th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div></div>';
    document.getElementById('cat-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var name = document.getElementById('cat-name').value.trim();
      if (!name) return;
      if (db.categories.some(function (c) { return c.name.toLowerCase() === name.toLowerCase(); }))
        return toast('That category already exists.');
      db.categories.push({ id: 'cat-' + Date.now(), name: name }); save(); render();
      toast('Category "' + name + '" added.');
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-rename]'), function (b) {
      b.addEventListener('click', function () {
        var cat = db.categories.filter(function (c) { return c.id === b.getAttribute('data-rename'); })[0];
        var name = prompt('Rename category', cat.name);
        if (name && name.trim()) { cat.name = name.trim(); save(); render(); toast('Category renamed.'); }
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-delcat]'), function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-delcat');
        if (db.complaints.some(function (c) { return c.categoryId === id; }))
          return toast('Cannot delete: complaints already use this category.');
        db.categories = db.categories.filter(function (c) { return c.id !== id; });
        save(); render(); toast('Category deleted.');
      });
    });
  }

  function renderUsers(user) {
    var rows = db.users.map(function (u) {
      var count = u.role === 'student'
        ? db.complaints.filter(function (c) { return c.studentId === u.id; }).length
        : u.role === 'staff'
        ? db.complaints.filter(function (c) { return c.staffId === u.id; }).length : 0;
      return '<tr><td><span class="avatar sm" style="display:inline-flex;vertical-align:middle;margin-right:9px">' +
        initials(u.name) + '</span><b>' + esc(u.name) + '</b><br><small style="margin-left:39px">' + esc(u.email) + '</small></td>' +
        '<td><span class="role" style="background:#eef2f7;color:var(--navy);border-color:var(--line)">' + esc(u.role) + '</span></td>' +
        '<td>' + esc(u.dept) + '</td>' +
        '<td>' + (u.role === 'admin' ? '—' : count) + '</td>' +
        '<td>' + (u.active ? 'Active' : '<span class="pri pri-Urgent">Deactivated</span>') + '</td>' +
        '<td>' + (u.id === user.id ? '' :
          '<button class="btn secondary small" data-toggle-user="' + u.id + '">' +
          (u.active ? 'Deactivate' : 'Reactivate') + '</button>') + '</td></tr>';
    }).join('');
    document.getElementById('main').innerHTML =
      '<h1>Users</h1><p class="sub">Students register themselves. Staff and admin accounts are managed here.</p>' +
      '<div class="panel"><h3>Add staff account</h3><form id="staff-form"><div class="grid2">' +
        '<div class="field"><label>Full name</label><input id="s-name" required></div>' +
        '<div class="field"><label>Department</label><input id="s-dept" placeholder="e.g. Electrical" required></div>' +
        '<div class="field"><label>Email</label><input id="s-email" type="email" required></div>' +
        '<div class="field"><label>Temporary password</label><input id="s-pass" required></div>' +
      '</div><button class="btn" type="submit">Add staff member</button></form></div>' +
      '<div class="panel"><div class="table-wrap"><table><thead><tr><th>User</th><th>Role</th><th>Department</th>' +
      '<th>Complaints</th><th>Status</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
    document.getElementById('staff-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var input = { name: document.getElementById('s-name').value,
                    email: document.getElementById('s-email').value.trim(),
                    password: document.getElementById('s-pass').value };
      var errors = Core.validateRegistration(input, db.users);
      if (errors.length) return toast(errors.join(' '));
      db.users.push({ id: 'u' + Date.now(), name: input.name.trim(), email: input.email,
        pass: Core.hashPassword(input.password), role: 'staff',
        dept: document.getElementById('s-dept').value.trim(), active: true });
      save(); render(); toast('Staff account created for ' + input.name.trim() + '.');
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-toggle-user]'), function (b) {
      b.addEventListener('click', function () {
        var u = userById(b.getAttribute('data-toggle-user'));
        u.active = !u.active; save(); render();
        toast(u.name + (u.active ? ' reactivated.' : ' deactivated.'));
      });
    });
  }

  /* Deep-link for screenshots / viva: ?demo=student|staff|admin
     and optional &view=list|detail|new|notifications &id=CCT-1001 */
  (function demoLink() {
    var q = new URLSearchParams(location.search);
    var demo = q.get('demo');
    if (demo) {
      var map = { student: 'u-student', staff: 'u-staff1', admin: 'u-admin' };
      if (map[demo]) {
        session = { userId: map[demo] };
        localStorage.setItem(SESSION_KEY, JSON.stringify(session));
        view = { name: q.get('view') || 'dashboard', complaintId: q.get('id') || null };
      }
    }
  })();

  render();
})();
