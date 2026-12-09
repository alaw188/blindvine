(() => {
  "use strict";

  const STORE_KEY = "blindvine-prototype-v1";
  const MASTER_EMAIL = "master@blindvine.club";
  const BAG_NUMBERS = Array.from({ length: 30 }, (_, index) => index + 1);
  const providers = ["Microsoft", "Facebook", "Apple", "Google"];
  const initialData = {
    session: null,
    currentEventId: null,
    users: [
      { id: "master", name: "Alex Morgan", email: MASTER_EMAIL, master: true, host: true, blocked: false },
      { id: "leo", name: "Leo Martin", email: "leo@example.com", master: false, host: true, blocked: false },
      { id: "clara", name: "Clara Bennett", email: "clara@example.com", master: false, host: false, blocked: false },
      { id: "julian", name: "Julian Chen", email: "julian@example.com", master: false, host: false, blocked: false },
      { id: "ines", name: "Ines Laurent", email: "ines@example.com", master: false, host: false, blocked: false },
    ],
    events: [
      {
        id: "event-001", name: "An Evening in Burgundy", date: "2026-12-19", pin: "V7K2P9", creatorId: "leo",
        members: ["leo", "clara", "julian", "ines"], bagOrder: [3, 5, 1, 4, 2],
        submissions: [
          { id: "wine-1", userId: "leo", number: 1, name: "Domaine Arlaud", vintage: "2019", category: "Red", notes: "Perfumed red cherry and wild strawberry, with rose petal, subtle earth and finely layered spice. Elegant Pinot Noir from Morey-Saint-Denis.", grapes: "Pinot Noir", region: "Morey-Saint-Denis, Burgundy", bag: 3 },
          { id: "wine-2", userId: "leo", number: 2, name: "Domaine Huet Le Mont", vintage: "2021", category: "White", notes: "Quince, lemon curd and white flowers meet a fine mineral thread. Bright Chenin Blanc with a long, gently honeyed finish.", grapes: "Chenin Blanc", region: "Vouvray, Loire Valley", bag: 5 },
          { id: "wine-3", userId: "clara", number: 1, name: "Bollinger Special Cuvée", vintage: "NV", category: "Bubbles", notes: "Baked apple, toasted brioche and hazelnut, balanced by citrus and a persistent, fine mousse. A generous Champagne blend.", grapes: "Pinot Noir, Chardonnay, Meunier", region: "Champagne, France", bag: 1 },
          { id: "wine-4", userId: "julian", number: 1, name: "Produttori del Barbaresco", vintage: "2020", category: "Red", notes: "Tart cherry, dried herbs and anise with Nebbiolo's signature rose, lifted tannin and a long savory finish.", grapes: "Nebbiolo", region: "Barbaresco, Piedmont", bag: 4 },
          { id: "wine-5", userId: "ines", number: 1, name: "Domaine Weinbach Riesling", vintage: "2022", category: "White", notes: "Lime blossom, ripe citrus and a slate-like mineral edge. Focused, dry and beautifully persistent Riesling.", grapes: "Riesling", region: "Alsace, France", bag: 2 },
        ],
        guesses: {
          1: { leo: "Pinot Noir from California, 2018", julian: "Champagne, mostly Pinot Noir", ines: "Non-vintage Champagne, Pinot-led" },
          2: { leo: "German Riesling, Mosel", clara: "Dry Riesling from Alsace", julian: "Alsace Riesling, 2022" },
          3: { clara: "Pinot Noir, Burgundy, 2019", julian: "Red Burgundy, maybe Morey", ines: "Pinot from the Côte de Nuits" },
          4: { leo: "Nebbiolo from Barbaresco", clara: "Barolo, 2019", ines: "Nebbiolo, Piedmont" },
          5: { clara: "Loire Chenin Blanc", julian: "Vouvray, 2021", ines: "Chenin Blanc, Loire" },
        },
        scores: { leo: { 1: 0, 2: 1, 4: 2 }, clara: { 2: 2, 3: 1, 4: 0 }, julian: { 1: 1, 2: 2, 3: 1, 5: 2 }, ines: { 1: 2, 2: 2, 3: 1, 4: 1 } },
        locked: {}, revealed: { 1: true }, removed: [],
      },
      {
        id: "event-002", name: "The Winter Cellar", date: "2027-01-16", pin: "N4R8C1", creatorId: "master",
        members: ["master", "clara"], bagOrder: [], submissions: [], guesses: {}, scores: {}, locked: {}, revealed: {}, removed: [],
      },
    ],
    blockedEmails: [],
  };

  let state = loadState();
  let currentView = "lobby";
  let activeRoomTab = "bags";
  let selectedBag = null;
  let submissionDraft = null;
  let toastTimer;

  function loadState() {
    try {
      const saved = localStorage.getItem(STORE_KEY);
      return saved ? JSON.parse(saved) : structuredClone(initialData);
    } catch (error) {
      console.error("Could not load Blindvine prototype state.", error);
      return structuredClone(initialData);
    }
  }
  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch (error) {
      console.error("Could not save Blindvine prototype state.", error);
      notify("Changes could not be saved in this browser.", true);
    }
  }
  function userById(id) { return state.users.find((user) => user.id === id); }
  function currentUser() { return userById(state.session); }
  function eventById(id = state.currentEventId) { return state.events.find((event) => event.id === id); }
  function isHost(event = eventById()) { const user = currentUser(); return Boolean(user && (user.master || (user.host && event?.creatorId === user.id))); }
  function isMember(event, userId = state.session) { return Boolean(event?.members.includes(userId) && !event.removed.includes(userId)); }
  function canAccessEvent(event) { return Boolean(currentUser()?.master || isMember(event)); }
  function esc(value = "") {
    return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
  }
  function initials(name = "?") { return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase(); }
  function dateParts(date) {
    const parsed = new Date(`${date}T12:00:00`);
    return { day: parsed.toLocaleDateString("en", { day: "2-digit" }), month: parsed.toLocaleDateString("en", { month: "short" }) };
  }
  function formatDate(date) {
    if (!date) return "Date to be decided";
    return new Date(`${date}T12:00:00`).toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  }
  function notify(message, error = false) {
    const toast = document.querySelector("#toast");
    if (!toast) return;
    toast.textContent = message;
    toast.className = `toast show${error ? " error" : ""}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.className = "toast"; }, 3200);
  }
  function makePin() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let pin;
    do { pin = Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join(""); }
    while (state.events.some((event) => event.pin === pin));
    return pin;
  }
  function render() {
    const root = document.querySelector("#app");
    const user = currentUser();
    if (!user || user.blocked) {
      if (user?.blocked) state.session = null;
      root.innerHTML = renderLanding();
      bindGlobal();
      return;
    }
    if (currentView === "room" && (!eventById() || !canAccessEvent(eventById()))) currentView = "lobby";
    root.innerHTML = `<div class="app-shell">${renderTopbar()}<div class="shell-body">${renderSidebar()}<main class="main">${currentView === "room" ? renderRoom() : currentView === "profile" ? renderProfile() : renderLobby()}</main></div></div>`;
    bindGlobal();
    bindApp();
  }
  function renderLanding() {
    return `<main class="landing">
      <section class="landing-left"><a class="brand" href="#" aria-label="Blindvine home"><span class="brand-mark">B</span> blindvine</a>
        <div class="landing-copy"><div class="eyebrow">A private wine club</div><h1 class="serif">The pleasure is in the discovery.</h1><p>Gather around the table. Taste without preconception. Let a shared bottle become a story worth remembering.</p>
          <div class="auth-label" style="margin-top:34px">Enter the tasting room</div>
          <div class="auth-actions">${providers.map((provider) => `<button class="button outline auth-provider" data-provider="${provider}" style="border-color:rgba(255,255,255,.24);color:#fffaf5"><span class="provider-icon">${provider === "Google" ? "G" : provider === "Apple" ? "●" : provider === "Facebook" ? "f" : "▦"}</span> Continue with ${provider}</button>`).join("")}</div>
          <p class="auth-note">Sign in or create your private club account with a connected provider. Email and password sign-in is not available.</p>
          <p class="auth-error" id="auth-error" hidden></p>
        </div>
        <div class="landing-bottom"><span>Good wine. Good company.</span><span>Est. for the curious</span></div>
      </section>
      <section class="landing-art" aria-label="A wine bottle in a candlelit cellar"><div class="wine-still"><div class="wine-bottle"><div class="bottle-label"><span>Maison</span><small>La belle inconnue</small><span>2019</span></div></div></div><div class="art-caption">A little mystery makes the evening.</div></section>
    </main>`;
  }
  function renderTopbar() {
    const user = currentUser();
    return `<header class="topbar"><a class="brand" href="#" data-action="lobby"><span class="brand-mark">B</span> blindvine</a><div class="topbar-right"><button class="profile-button" data-action="profile"><span class="avatar">${esc(initials(user.name))}</span><span class="profile-text"><strong>${esc(user.name)}</strong><small>${user.master ? "Head Admin" : user.host ? "Event Host" : "Tasting guest"}</small></span></button><button class="icon-button" title="Sign out" aria-label="Sign out" data-action="signout">↗</button></div></header>`;
  }
  function renderSidebar() {
    const user = currentUser();
    return `<nav class="sidebar" aria-label="Main navigation"><p class="nav-caption">Your club</p>
      <button class="nav-link ${currentView === "lobby" ? "active" : ""}" data-action="lobby"><span class="nav-icon">⌂</span><span>Lobby</span></button>
      ${state.currentEventId && eventById() && canAccessEvent(eventById()) ? `<button class="nav-link ${currentView === "room" ? "active" : ""}" data-action="room"><span class="nav-icon">◉</span><span>Current night</span></button>` : ""}
      <button class="nav-link ${currentView === "profile" ? "active" : ""}" data-action="profile"><span class="nav-icon">♙</span><span>My profile</span></button>
      ${user.master ? `<button class="nav-link" data-action="master"><span class="nav-icon">✦</span><span>Club administration</span></button>` : ""}
      <div class="sidebar-bottom">An intimate space for thoughtful tasting.<br />Your table, your people.</div></nav>`;
  }
  function renderLobby() {
    const user = currentUser();
    const ownEvents = state.events.filter((event) => (event.creatorId === user.id || user.master) && (user.master || !event.removed.includes(user.id)));
    const otherEvents = state.events.filter((event) => event.creatorId !== user.id && !user.master && isMember(event));
    return `<div class="welcome-strip"><div><div class="eyebrow">Welcome back</div><h1 class="serif">A good evening begins here.</h1><p>Your next glass is waiting to be discovered.</p></div><div class="welcome-stat"><strong>${ownEvents.length + otherEvents.length}</strong><span>Your tasting nights</span></div></div>
      <div class="lobby-grid"><div>
        ${ownEvents.length ? `<section class="event-section"><div class="section-head"><div><div class="eyebrow">At your table</div><h2 class="section-title">${user.master ? "All tasting nights" : "Hosted by you"}</h2></div>${user.host || user.master ? `<button class="button" data-action="create-event">＋ Create a night</button>` : ""}</div><div class="event-list">${ownEvents.map((event) => renderEventCard(event, true)).join("")}</div></section>` : user.host || user.master ? `<section class="event-section"><div class="section-head"><div><div class="eyebrow">Make it an occasion</div><h2 class="section-title">Host a tasting night</h2></div><button class="button" data-action="create-event">＋ Create a night</button></div><div class="empty-state"><strong>Bring your people together</strong>Create a private room and share its six-character key with your guests.</div></section>` : ""}
        ${otherEvents.length ? `<section class="event-section"><div class="section-head"><div><div class="eyebrow">Around the table</div><h2 class="section-title">Hosted by others</h2></div></div><div class="event-list">${otherEvents.map((event) => renderEventCard(event, false)).join("")}</div></section>` : ""}
        ${!ownEvents.length && !otherEvents.length ? `<section class="event-section"><div class="section-head"><div><div class="eyebrow">Your invitations</div><h2 class="section-title">No nights on the calendar</h2></div></div><div class="empty-state"><strong>Your next great bottle is one invitation away.</strong>Join a night with its private key, or host one of your own.</div></section>` : ""}
        ${user.master ? renderMasterPanel() : ""}
      </div><aside class="card side-card"><div class="eyebrow">A private invitation</div><h3>Join a tasting night</h3><p>Enter the six-character key shared by your host. Rooms are never searchable.</p><form class="pin-entry" id="join-form"><input name="pin" maxlength="6" placeholder="6-CHAR KEY" aria-label="Tasting night key" autocomplete="off" required /><button class="button" type="submit">Join</button></form><hr class="divider" /><div class="how-step"><b>1</b><span>Enter the key your host sent you.</span></div><div class="how-step"><b>2</b><span>Submit a wine, or simply bring your palate.</span></div><div class="how-step"><b>3</b><span>Taste, guess, and see the bottles revealed.</span></div></aside></div>`;
  }
  function renderEventCard(event, own) {
    const creator = userById(event.creatorId);
    const date = dateParts(event.date);
    const canManage = isHost(event);
    return `<article class="card event-card"><div class="event-date"><span>${esc(date.day)}</span><small>${esc(date.month)}</small></div><div class="event-details"><h3>${esc(event.name)}</h3><p>${esc(formatDate(event.date))} · ${event.members.length} at the table</p><p class="creator">Hosted by ${esc(creator?.name || "Club member")}</p></div><div class="event-actions"><button class="button" data-action="open-event" data-id="${esc(event.id)}">Enter night</button>${canManage ? `<button class="button outline" data-action="delete-event" data-id="${esc(event.id)}">Delete</button>` : ""}</div></article>`;
  }
  function renderMasterPanel() {
    const nonMaster = state.users.filter((user) => !user.master);
    return `<section class="master-panel card"><div class="row between"><div><div class="eyebrow">Head admin</div><h3>Club administration</h3></div><span class="pill">Master account</span></div><p class="small muted">Grant or revoke host privileges, block accounts, or refresh any tasting-night key.</p><div>${nonMaster.map((user) => `<div class="host-user-row"><div><strong>${esc(user.name)} ${user.blocked ? "· Blocked" : ""}</strong><small>${esc(user.email)}</small></div><div class="row"><button class="button subtle" data-action="toggle-host" data-id="${esc(user.id)}">${user.host ? "Revoke host" : "Make host"}</button><button class="button subtle" data-action="toggle-block" data-id="${esc(user.id)}">${user.blocked ? "Unblock" : "Block"}</button></div></div>`).join("")}</div><div class="row" style="margin-top:15px"><input class="inline-input" id="new-host-email" type="email" placeholder="Invite by email address" aria-label="Email address" /><button class="button outline" data-action="add-host">Add host</button></div><p class="small muted">Host access applies to an existing account in this prototype; invitation delivery requires account-provider setup.</p></section>`;
  }
  function renderRoom() {
    const event = eventById();
    if (!event) return "";
    const host = isHost(event);
    const tabs = host ? [["bags", "Taste & guess"], ["order", "Pouring order"], ["submissions", "Wine submissions"], ["host", "Host desk"], ["scoreboard", "Scoreboard"]] : [["bags", "Taste & guess"], ["order", "Pouring order"], ["submissions", "My wines"], ["scoreboard", "Scoreboard"]];
    return `<div class="room-heading"><div><div class="eyebrow">Private tasting night</div><h1>${esc(event.name)}</h1><p>${esc(formatDate(event.date))} · Hosted by ${esc(userById(event.creatorId)?.name || "Club member")}</p></div><div class="room-heading-actions">${host ? `<button class="button outline" data-action="refresh-pin" data-id="${esc(event.id)}">↻ Refresh key</button>` : ""}${(currentUser().master || event.creatorId === state.session) ? `<button class="button outline" data-action="delete-event" data-id="${esc(event.id)}">Delete night</button>` : ""}</div></div>
      <div class="room-tabs">${tabs.map(([key, title]) => `<button class="room-tab ${activeRoomTab === key ? "active" : ""}" data-room-tab="${key}">${title}</button>`).join("")}</div>
      ${activeRoomTab === "bags" ? renderBags(event) : activeRoomTab === "order" ? renderOrder(event) : activeRoomTab === "submissions" ? renderSubmissions(event) : activeRoomTab === "host" && host ? renderHostDesk(event) : renderScoreboard(event)}`;
  }
  function bagSub(event, number) { return event.submissions.find((submission) => Number(submission.bag) === Number(number)); }
  function activeBags(event) {
    const used = event.submissions.map((submission) => Number(submission.bag)).filter(Boolean);
    return [...new Set(used)].sort((a, b) => a - b);
  }
  function renderBags(event) {
    const bags = activeBags(event);
    if (!bags.length) return `<div class="empty-state"><strong>No bags have been mapped yet.</strong>Once your host assigns a bag number to a confirmed wine, it will appear here.</div>`;
    const chosen = selectedBag && bags.includes(Number(selectedBag)) ? Number(selectedBag) : bags[0];
    selectedBag = chosen;
    return `<div class="room-layout"><section><div class="section-head"><div><div class="eyebrow">Out of sequence? No problem.</div><h2 class="section-title">Choose a bag</h2></div><span class="pill">${bags.length} active ${bags.length === 1 ? "bag" : "bags"}</span></div><div class="bag-grid">${(event.bagOrder.length ? event.bagOrder.filter((bag) => bags.includes(bag)) : bags).map((number) => {
      const wine = bagSub(event, number);
      const owner = userById(wine.userId);
      return `<button class="card bag-card" data-action="select-bag" data-bag="${number}" aria-label="Choose Bag ${number}"><h3>Bag #${number}</h3><p>${esc(wine.category)}</p>${event.revealed[number] ? `<span class="pill revealed">Revealed</span>` : `<span class="pill ${event.locked[number] ? "locked" : "open"}">${event.locked[number] ? "Locked" : "Open"}</span>`}${owner?.id === state.session && !event.revealed[number] ? `<span class="bag-owner">YOUR BOTTLE</span>` : ""}</button>`;
    }).join("")}</div>${renderGuessPanel(event, chosen)}</section><aside class="stack"><div class="card join-code"><span>Tonight's private key</span><strong>${esc(event.pin)}</strong></div><div class="card side-card"><div class="eyebrow">At the table</div><h3>${event.members.filter((id) => !event.removed.includes(id)).length} guests</h3><div class="mini-list">${event.members.filter((id) => !event.removed.includes(id)).map((id) => `<div class="member-row"><span class="avatar">${esc(initials(userById(id)?.name || "?"))}</span><span>${esc(userById(id)?.name || "Member")}</span>${id === event.creatorId ? `<small>HOST</small>` : ""}</div>`).join("")}</div></div></aside></div>`;
  }
  function renderGuessPanel(event, bag) {
    const wine = bagSub(event, bag);
    if (!wine) return "";
    const owner = wine.userId === state.session;
    const revealed = Boolean(event.revealed[bag]);
    const guess = event.guesses[bag]?.[state.session] || "";
    const allGuesses = Object.entries(event.guesses[bag] || {}).filter(([id]) => !event.removed.includes(id));
    return `<div class="card guess-area"><div class="row between"><div><div class="eyebrow">Selected pour</div><h3>Bag #${bag} · ${esc(wine.category)}</h3></div><span class="pill ${event.locked[bag] ? "locked" : "open"}">${event.locked[bag] ? "Guessing locked" : "Guessing open"}</span></div>
      ${owner && !revealed ? `<div class="own-wine"><span class="badge">Your Submission · No points awarded</span><h4>${esc(wine.name)} ${esc(wine.vintage)}</h4><p>${esc(wine.notes)}</p></div>` : ""}
      ${revealed ? `<div class="revealed-wine"><div class="eyebrow">The bottle revealed</div><h3>${esc(wine.name)} <span class="muted">${esc(wine.vintage)}</span></h3><p>${esc(wine.category)} · ${esc(wine.region)} · ${esc(wine.grapes)}<br />${esc(wine.notes)}<br /><strong>Brought by ${esc(userById(wine.userId)?.name || "a guest")}</strong></p></div>` : ""}
      ${!owner && !revealed ? `<p>What do you think is in the glass? Try a grape, region, producer, or vintage.</p><textarea id="guess-input" placeholder="Add your tasting notes and guess…" ${event.locked[bag] ? "disabled" : ""}>${esc(guess)}</textarea><div class="row between" style="margin-top:10px"><span class="small muted">${guess ? "Your guess is saved." : "Your guess is private until reveal."}</span><button class="button" data-action="save-guess" data-bag="${bag}" ${event.locked[bag] ? "disabled" : ""}>${guess ? "Update guess" : "Save guess"}</button></div>` : ""}
      ${revealed && allGuesses.length ? `<div class="guess-list">${allGuesses.map(([id, text]) => `<div class="card guess-row"><span class="avatar">${esc(initials(userById(id)?.name || "?"))}</span><div><strong>${esc(userById(id)?.name || "Guest")}${id === wine.userId ? " · Bottle owner" : ""}</strong><p>${esc(text)}</p></div>${event.scores[id]?.[bag] !== undefined ? `<span class="points">${event.scores[id][bag]} pts</span>` : ""}</div>`).join("")}</div>` : ""}</div>`;
  }
  function renderOrder(event) {
    const bags = event.bagOrder.filter((number) => bagSub(event, number));
    if (!bags.length) return `<div class="empty-state"><strong>The host hasn't set the pouring order.</strong>Bag numbers follow the preprinted bottle labels. The tasting sequence can be anything you like.</div>`;
    return `<div class="section-head"><div><div class="eyebrow">The evening, your way</div><h2 class="section-title">Pouring sequence</h2><p class="muted small">Bag numbers are preprinted. The host can arrange the tasting order independently.</p></div></div><div class="order-list">${bags.map((number, index) => { const wine = bagSub(event, number); return `<div class="card order-item"><strong>${String(index + 1).padStart(2, "0")}</strong><span class="order-details">Next pour · Bag #${number} · ${esc(wine?.category || "")}</span></div>`; }).join("")}</div>`;
  }
  function renderSubmissions(event) {
    const mine = event.submissions.filter((submission) => submission.userId === state.session);
    const host = isHost(event);
    const visible = host ? event.submissions : mine;
    return `<div class="section-head"><div><div class="eyebrow">${host ? "Host view" : "Your private cellar"}</div><h2 class="section-title">${host ? "Confirmed submissions" : "My wines"}</h2><p class="muted small">${host ? "Map each guest's wine to its preprinted bag number." : "Only you can see your wine details here. Other guests see only a bag number and category."}</p></div>${isMember(event) ? `<button class="button" data-action="new-submission">＋ Submit a wine</button>` : ""}</div>
      ${!visible.length ? `<div class="empty-state"><strong>${host ? "No confirmed wines yet." : "You haven't submitted a bottle."}</strong>${host ? "Guests can submit one or more wines for the evening." : "Bring a bottle and add its details when you're ready."}</div>` : `<div class="submissions">${visible.map((wine) => renderSubmissionRow(event, wine, host)).join("")}</div>`}`;
  }
  function renderSubmissionRow(event, wine, host) {
    const user = userById(wine.userId);
    return `<article class="card submission-row"><span class="submission-tag">${esc(user?.name || "Guest")} ${wine.number}</span><div><h4>${host ? `${esc(wine.name)} · ${esc(wine.vintage)}` : `${esc(wine.category)} wine`}</h4><p>${host ? `${esc(wine.category)} · ${esc(wine.region)} · ${esc(wine.grapes)}` : "Your submission is confirmed and private."}</p></div>${host ? `<select aria-label="Assign bag for ${esc(user?.name || "guest")} ${wine.number}" data-action="map-bag" data-wine="${esc(wine.id)}"><option value="">Unassigned bag</option>${BAG_NUMBERS.map((number) => `<option value="${number}" ${Number(wine.bag) === number ? "selected" : ""}>Bag #${number}</option>`).join("")}</select>` : ""}</article>`;
  }
  function renderHostDesk(event) {
    const bags = activeBags(event);
    return `<div class="section-head"><div><div class="eyebrow">Host desk</div><h2 class="section-title">The reveal is yours</h2><p class="muted small">Bottles stay covered here until you reveal them—save the surprise for yourself, too.</p></div><button class="button gold" data-action="reveal-all" ${bags.every((bag) => event.revealed[bag]) ? "disabled" : ""}>Reveal all bags</button></div>
      ${!bags.length ? `<div class="empty-state"><strong>Nothing to reveal just yet.</strong>Map submitted wines to the preprinted bag numbers first.</div>` : bags.map((bag) => {
        const wine = bagSub(event, bag);
        const revealed = Boolean(event.revealed[bag]);
        const owner = userById(wine.userId);
        const guesses = Object.entries(event.guesses[bag] || {}).filter(([id]) => !event.removed.includes(id));
        return `<article class="card host-bag"><div class="host-bag-top"><div><div class="eyebrow">Bag #${bag} · ${esc(wine.category)}</div><h3>${revealed ? `${esc(wine.name)} · ${esc(wine.vintage)}` : "Bottle still covered"}</h3><p class="small muted">${revealed ? `Brought by ${esc(owner?.name || "Guest")}` : "Reveal this bag when the table is ready."}</p></div><div class="row"><button class="button outline" data-action="toggle-lock" data-bag="${bag}">${event.locked[bag] ? "Unlock guesses" : "Lock guesses"}</button><button class="button ${revealed ? "outline" : ""}" data-action="toggle-reveal" data-bag="${bag}">${revealed ? "Hide wine" : "Reveal wine"}</button></div></div>
          ${revealed ? `<div class="wine-detail"><strong>${esc(wine.name)} ${esc(wine.vintage)}</strong><br />${esc(wine.region)} · ${esc(wine.grapes)}<br />${esc(wine.notes)}</div>` : `<p class="reveal-note">Wine name, producer, vintage, owner, and notes are concealed from the host until reveal.</p>`}
          <div style="margin-top:15px"><div class="eyebrow">Guest guesses · ${guesses.length}</div>${guesses.length ? guesses.map(([id, text]) => `<div class="grading-row"><div><small>${esc(userById(id)?.name || "Guest")}${id === wine.userId ? " · BOTTLE OWNER — EXCLUDED" : ""}</small><p>${esc(text)}</p></div>${id === wine.userId ? `<span class="small muted">No points</span>` : `<div class="grade-buttons">${[[2, "Correct"], [1, "Partial"], [0, "Incorrect"]].map(([points, label]) => `<button class="${event.scores[id]?.[bag] === points ? "selected" : ""}" data-action="grade" data-bag="${bag}" data-user="${esc(id)}" data-points="${points}">${label} · ${points}</button>`).join("")}</div>`}</div>`).join("") : `<p class="reveal-note">Guesses will appear here as guests submit them.</p>`}</div></article>`;
      }).join("")}
      <section class="card side-card" style="margin-top:23px"><div class="row between"><div><div class="eyebrow">At the table</div><h3>Manage guests</h3></div><span class="pill">${event.members.filter((id) => !event.removed.includes(id)).length} guests</span></div><div>${event.members.filter((id) => id !== event.creatorId && !event.removed.includes(id)).map((id) => `<div class="guest-admin-row"><div class="member-row"><span class="avatar">${esc(initials(userById(id)?.name || "?"))}</span><span>${esc(userById(id)?.name || "Guest")}</span><small>${event.submissions.filter((wine) => wine.userId === id).length} wines</small></div><button class="button subtle" data-action="remove-member" data-user="${esc(id)}">Remove</button></div>`).join("") || `<p class="small muted">No other guests to manage.</p>`}</div></section>`;
  }
  function totalsFor(event, userId) {
    return Object.values(event.scores[userId] || {}).reduce((total, points) => total + Number(points), 0);
  }
  function renderScoreboard(event) {
    const members = event.members.filter((id) => !event.removed.includes(id)).sort((a, b) => totalsFor(event, b) - totalsFor(event, a));
    return `<div class="section-head"><div><div class="eyebrow">A little friendly rivalry</div><h2 class="section-title">The leaderboard</h2><p class="muted small">Everyone at the table can see the live scores. Your own bottle never earns points.</p></div><span class="pill open">Live scores</span></div><div class="card" style="overflow-x:auto"><table class="score-table"><thead><tr><th>Place</th><th>Taster</th><th>Guesses graded</th><th>Points</th></tr></thead><tbody>${members.map((id, index) => `<tr><td class="rank">${String(index + 1).padStart(2, "0")}</td><td><div class="row"><span class="avatar" style="width:29px;height:29px;font-size:10px">${esc(initials(userById(id)?.name || "?"))}</span><strong>${esc(userById(id)?.name || "Guest")}${id === event.creatorId ? " · Host" : ""}</strong></div></td><td>${Object.keys(event.scores[id] || {}).length}</td><td class="score-number">${totalsFor(event, id)} <span class="small muted">pts</span></td></tr>`).join("")}</tbody></table></div>`;
  }
  function renderProfile() {
    const user = currentUser();
    return `<div class="section-head"><div><div class="eyebrow">Your account</div><h2 class="section-title">A name for the guest list</h2><p class="muted small">Update how you appear to your tasting group.</p></div></div><section class="card side-card" style="max-width:540px"><div class="row" style="margin-bottom:20px"><span class="avatar" style="width:49px;height:49px;font-size:18px">${esc(initials(user.name))}</span><div><div class="eyebrow">${user.master ? "Head admin" : user.host ? "Event host" : "Tasting guest"}</div><strong>${esc(user.name)}</strong></div></div><form id="profile-form"><div class="field"><label for="profile-name">Display name</label><input id="profile-name" name="name" maxlength="50" value="${esc(user.name)}" required /></div><div class="field"><label>Account email</label><input value="${esc(user.email)}" readonly /></div><button class="button" type="submit">Save profile</button></form><hr class="divider" /><p class="small muted">Signed in with a connected identity provider. Email and password authentication is not offered.</p></section>`;
  }
  function bindGlobal() {
    document.querySelectorAll(".auth-provider").forEach((button) => button.addEventListener("click", () => {
      const error = document.querySelector("#auth-error");
      error.textContent = `${button.dataset.provider} sign-in is not connected yet. Configure OAuth credentials and a server-side identity provider to enable account access.`;
      error.hidden = false;
    }));
    document.querySelectorAll("[data-action='lobby']").forEach((button) => button.addEventListener("click", (event) => { event.preventDefault(); currentView = "lobby"; render(); }));
    document.querySelectorAll("[data-action='room']").forEach((button) => button.addEventListener("click", () => { currentView = "room"; activeRoomTab = "bags"; render(); }));
    document.querySelectorAll("[data-action='profile']").forEach((button) => button.addEventListener("click", () => { currentView = "profile"; render(); }));
    document.querySelectorAll("[data-action='signout']").forEach((button) => button.addEventListener("click", () => { state.session = null; state.currentEventId = null; currentView = "lobby"; save(); render(); }));
    document.querySelectorAll("[data-action='master']").forEach((button) => button.addEventListener("click", () => { currentView = "lobby"; document.querySelector(".master-panel")?.scrollIntoView({ behavior: "smooth" }); }));
    document.querySelector("#profile-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const name = new FormData(event.currentTarget).get("name").trim();
      if (!name) return notify("Please enter a display name.", true);
      currentUser().name = name;
      save(); render(); notify("Your profile has been updated.");
    });
  }
  function bindApp() {
    document.querySelector("#join-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const pin = new FormData(event.currentTarget).get("pin").trim().toUpperCase();
      const room = state.events.find((candidate) => candidate.pin === pin);
      if (!/^[A-Z0-9]{6}$/.test(pin)) return notify("Enter a six-character tasting key.", true);
      if (!room) return notify("That key doesn't match a tasting night.", true);
      if (state.blockedEmails.includes(currentUser().email) || currentUser().blocked) return notify("Your account cannot join this club.", true);
      if (!room.members.includes(state.session)) room.members.push(state.session);
      room.removed = room.removed.filter((id) => id !== state.session);
      state.currentEventId = room.id; currentView = "room"; activeRoomTab = "bags"; save(); render(); notify(`Welcome to ${room.name}.`);
    });
    document.querySelectorAll("[data-action='create-event']").forEach((button) => button.addEventListener("click", showCreateEvent));
    document.querySelectorAll("[data-action='open-event']").forEach((button) => button.addEventListener("click", () => {
      state.currentEventId = button.dataset.id; currentView = "room"; activeRoomTab = "bags"; selectedBag = null; render();
    }));
    document.querySelectorAll("[data-action='delete-event']").forEach((button) => button.addEventListener("click", () => deleteEvent(button.dataset.id)));
    document.querySelectorAll("[data-action='toggle-host']").forEach((button) => button.addEventListener("click", () => {
      const user = userById(button.dataset.id); user.host = !user.host; save(); render(); notify(`${user.name} is ${user.host ? "now" : "no longer"} an event host.`);
    }));
    document.querySelectorAll("[data-action='toggle-block']").forEach((button) => button.addEventListener("click", () => {
      const user = userById(button.dataset.id); user.blocked = !user.blocked;
      if (user.blocked) state.blockedEmails.push(user.email);
      else state.blockedEmails = state.blockedEmails.filter((email) => email !== user.email);
      save(); render(); notify(`${user.name} has been ${user.blocked ? "blocked" : "unblocked"}.`);
    }));
    document.querySelector("[data-action='add-host']")?.addEventListener("click", addHost);
    document.querySelectorAll("[data-room-tab]").forEach((button) => button.addEventListener("click", () => { activeRoomTab = button.dataset.roomTab; render(); }));
    document.querySelectorAll("[data-action='select-bag']").forEach((button) => button.addEventListener("click", () => { selectedBag = Number(button.dataset.bag); render(); }));
    document.querySelector("[data-action='new-submission']")?.addEventListener("click", () => showSubmissionModal());
    document.querySelectorAll("[data-action='map-bag']").forEach((select) => select.addEventListener("change", () => mapBag(select.dataset.wine, select.value)));
    document.querySelector("[data-action='save-guess']")?.addEventListener("click", (button) => {
      const bag = Number(button.currentTarget.dataset.bag);
      const event = eventById();
      if (event.locked[bag]) return notify("Guessing is locked for this bag.", true);
      const wine = bagSub(event, bag);
      if (wine?.userId === state.session) return notify("Your own wine is not eligible for guessing.", true);
      const text = document.querySelector("#guess-input").value.trim();
      if (!text) return notify("Add a guess before saving.", true);
      event.guesses[bag] ||= {};
      event.guesses[bag][state.session] = text;
      save(); render(); notify("Your guess is saved.");
    });
    document.querySelectorAll("[data-action='toggle-lock']").forEach((button) => button.addEventListener("click", () => {
      const event = eventById(), bag = Number(button.dataset.bag);
      event.locked[bag] = !event.locked[bag]; save(); render(); notify(`Bag #${bag} guessing is ${event.locked[bag] ? "locked" : "open"}.`);
    }));
    document.querySelectorAll("[data-action='toggle-reveal']").forEach((button) => button.addEventListener("click", () => {
      const event = eventById(), bag = Number(button.dataset.bag);
      event.revealed[bag] = !event.revealed[bag]; save(); render(); notify(`Bag #${bag} is ${event.revealed[bag] ? "revealed to everyone" : "covered again"}.`);
    }));
    document.querySelector("[data-action='reveal-all']")?.addEventListener("click", () => {
      const event = eventById(); activeBags(event).forEach((bag) => { event.revealed[bag] = true; });
      save(); render(); notify("All mapped bottles are revealed to the table.");
    });
    document.querySelectorAll("[data-action='grade']").forEach((button) => button.addEventListener("click", () => {
      const event = eventById(), bag = Number(button.dataset.bag), id = button.dataset.user, points = Number(button.dataset.points);
      if (!event.revealed[bag]) return notify("Reveal this bottle before grading guesses.", true);
      if (bagSub(event, bag)?.userId === id) return notify("Bottle owners cannot score points on their own wine.", true);
      event.scores[id] ||= {}; event.scores[id][bag] = points;
      save(); render(); notify(`Score updated: ${points} ${points === 1 ? "point" : "points"}.`);
    }));
    document.querySelectorAll("[data-action='remove-member']").forEach((button) => button.addEventListener("click", () => {
      const event = eventById(), id = button.dataset.user;
      event.removed.push(id); event.members = event.members.filter((member) => member !== id);
      const removedBags = event.submissions.filter((wine) => wine.userId === id).map((wine) => Number(wine.bag)).filter(Boolean);
      event.submissions = event.submissions.filter((wine) => wine.userId !== id);
      event.bagOrder = event.bagOrder.filter((bag) => !removedBags.includes(Number(bag)));
      removedBags.forEach((bag) => { delete event.guesses[bag]; delete event.revealed[bag]; delete event.locked[bag]; });
      Object.values(event.guesses).forEach((guesses) => { delete guesses[id]; });
      delete event.scores[id]; save(); render(); notify(`${userById(id)?.name || "Guest"} has been removed from this night.`);
    }));
    document.querySelector("[data-action='refresh-pin']")?.addEventListener("click", () => {
      const event = eventById(); event.pin = makePin(); save(); render(); notify(`New private key: ${event.pin}`);
    });
    document.querySelectorAll("[data-action='move-order']").forEach((button) => button.addEventListener("click", () => moveOrder(Number(button.dataset.index), Number(button.dataset.delta))));
  }
  function showCreateEvent() {
    if (!currentUser().host && !currentUser().master) return notify("Only approved hosts can create a tasting night.", true);
    showModal(`<div class="modal-head"><div><div class="eyebrow">Set the table</div><h2>Create a tasting night</h2></div><button class="icon-button" data-modal-close aria-label="Close">×</button></div><form id="create-event-form"><div class="field"><label for="event-name">Event name</label><input id="event-name" name="name" maxlength="70" placeholder="An evening in Burgundy" required /></div><div class="field"><label for="event-date">Date</label><input id="event-date" name="date" type="date" required /></div><div class="modal-foot"><button type="button" class="button outline" data-modal-close>Cancel</button><button class="button" type="submit">Create private night</button></div></form>`);
    document.querySelector("#create-event-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const newEvent = { id: `event-${Date.now()}`, name: form.get("name").trim(), date: form.get("date"), pin: makePin(), creatorId: state.session, members: [state.session], bagOrder: [], submissions: [], guesses: {}, scores: {}, locked: {}, revealed: {}, removed: [] };
      state.events.push(newEvent); state.currentEventId = newEvent.id; currentView = "room"; activeRoomTab = "bags"; save(); render(); notify(`Night created. Private key: ${newEvent.pin}`);
    });
  }
  function showSubmissionModal(draft = null) {
    submissionDraft = draft;
    showModal(`<div class="modal-head"><div><div class="eyebrow">A bottle for the table</div><h2>${draft ? "Review your tasting notes" : "Submit a wine"}</h2></div><button class="icon-button" data-modal-close aria-label="Close">×</button></div>
      ${draft ? `<div class="card side-card" style="margin-bottom:15px"><div class="row between"><div><strong>${esc(draft.name)} · ${esc(draft.vintage)}</strong><div class="small muted">${esc(draft.category)}</div></div><button class="button subtle" data-action="edit-submission">Edit details</button></div></div><div class="field"><label for="notes">Tasting notes · editable</label><textarea id="notes" name="notes">${esc(draft.notes)}</textarea></div><div class="field"><label for="grapes">Grape varietals</label><input id="grapes" name="grapes" value="${esc(draft.grapes)}" /></div><div class="field"><label for="region">Region / appellation</label><input id="region" name="region" value="${esc(draft.region)}" /></div><p class="small muted">Review and edit every detail before confirming. This private prototype fills a starter draft locally; it does not fetch official or AI-generated wine notes.</p><div class="modal-foot"><button class="button outline" data-modal-close>Cancel</button><button class="button" data-action="confirm-submission">Confirm submission</button></div>` :
      `<form id="wine-form"><div class="field"><label for="wine-name">Wine name / producer</label><input id="wine-name" name="name" maxlength="100" placeholder="Domaine or producer" required /></div><div class="row"><div class="field" style="flex:1"><label for="wine-vintage">Vintage</label><input id="wine-vintage" name="vintage" maxlength="10" placeholder="2021 or NV" required /></div><div class="field" style="flex:1"><label for="wine-category">Category</label><select id="wine-category" name="category"><option>Red</option><option>White</option><option>Bubbles</option></select></div></div><div class="modal-foot"><button type="button" class="button outline" data-modal-close>Cancel</button><button class="button" type="submit">Fetch tasting notes</button></div></form>`}`);
    document.querySelector("#wine-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const wine = { name: form.get("name").trim(), vintage: form.get("vintage").trim().toUpperCase(), category: form.get("category") };
      wine.notes = `A thoughtful ${wine.category.toLowerCase()} wine with inviting fruit, a graceful texture, and a lingering finish. Review and personalize these starter notes before confirming.`;
      wine.grapes = "Add grape varietals";
      wine.region = "Add region / appellation";
      showSubmissionModal(wine);
    });
    document.querySelector("[data-action='edit-submission']")?.addEventListener("click", () => showSubmissionModal());
    document.querySelector("[data-action='confirm-submission']")?.addEventListener("click", () => {
      const notes = document.querySelector("#notes").value.trim();
      if (!notes) return notify("Add tasting notes before confirming.", true);
      const event = eventById(), userId = state.session;
      const number = event.submissions.filter((wine) => wine.userId === userId).length + 1;
      event.submissions.push({ id: `wine-${Date.now()}`, userId, number, name: submissionDraft.name, vintage: submissionDraft.vintage, category: submissionDraft.category, notes, grapes: document.querySelector("#grapes").value.trim(), region: document.querySelector("#region").value.trim(), bag: null });
      closeModal(); activeRoomTab = "submissions"; save(); render(); notify(`Wine submitted as ${currentUser().name} ${number}.`);
    });
  }
  function showModal(content) {
    closeModal();
    document.body.insertAdjacentHTML("beforeend", `<div class="modal-backdrop" id="modal-backdrop"><section class="modal" role="dialog" aria-modal="true">${content}</section></div>`);
    document.querySelector("#modal-backdrop").addEventListener("click", (event) => { if (event.target.id === "modal-backdrop" || event.target.closest("[data-modal-close]")) closeModal(); });
  }
  function closeModal() { document.querySelector("#modal-backdrop")?.remove(); }
  function mapBag(wineId, value) {
    const event = eventById(), wine = event.submissions.find((entry) => entry.id === wineId);
    if (!wine) return;
    const bag = value ? Number(value) : null;
    const assigned = event.submissions.find((entry) => entry.id !== wineId && Number(entry.bag) === bag);
    if (assigned) {
      notify(`Bag #${bag} is already assigned to ${userById(assigned.userId)?.name || "another guest"}.`, true);
      activeRoomTab = "submissions"; render(); return;
    }
    if (wine.bag) event.bagOrder = event.bagOrder.filter((number) => number !== Number(wine.bag));
    wine.bag = bag;
    if (bag && !event.bagOrder.includes(bag)) event.bagOrder.push(bag);
    save(); render(); notify(bag ? `Mapped ${userById(wine.userId)?.name} ${wine.number} to Bag #${bag}.` : "Bag assignment cleared.");
  }
  function moveOrder(index, delta) {
    const event = eventById(), target = index + delta;
    if (target < 0 || target >= event.bagOrder.length) return;
    [event.bagOrder[index], event.bagOrder[target]] = [event.bagOrder[target], event.bagOrder[index]];
    save(); render();
  }
  function renderOrderAdmin(event) {
    const bags = event.bagOrder.filter((number) => bagSub(event, number));
    return `<div class="section-head"><div><div class="eyebrow">Arrange the evening</div><h2 class="section-title">Pouring sequence</h2><p class="muted small">Reorder the pours with the arrows. Printed bag numbers stay unchanged.</p></div></div>${bags.length ? `<div class="order-list">${bags.map((number, index) => `<div class="card order-item"><strong>${String(index + 1).padStart(2, "0")}</strong><span class="order-details">Pour Bag #${number} · ${esc(bagSub(event, number)?.category || "")}</span><div class="order-controls"><button data-action="move-order" data-index="${index}" data-delta="-1" aria-label="Move up" ${index === 0 ? "disabled" : ""}>↑</button><button data-action="move-order" data-index="${index}" data-delta="1" aria-label="Move down" ${index === bags.length - 1 ? "disabled" : ""}>↓</button></div></div>`).join("")}</div>` : `<div class="empty-state"><strong>No mapped bags yet.</strong>Assign wines to their preprinted numbers in Wine submissions.</div>`}`;
  }
  function deleteEvent(id) {
    const event = state.events.find((entry) => entry.id === id);
    if (!event || !(currentUser().master || event.creatorId === state.session)) return notify("Only this night's host or the head admin can delete it.", true);
    if (!confirm(`Delete “${event.name}” and its tasting data? This cannot be undone.`)) return;
    state.events = state.events.filter((entry) => entry.id !== id);
    if (state.currentEventId === id) { state.currentEventId = null; currentView = "lobby"; }
    save(); render(); notify("Tasting night deleted.");
  }
  function addHost() {
    if (!currentUser().master) return;
    const input = document.querySelector("#new-host-email");
    const email = input.value.trim().toLowerCase();
    if (!email || !email.includes("@")) return notify("Enter a valid email address.", true);
    const user = state.users.find((entry) => entry.email.toLowerCase() === email);
    if (!user) return notify("That email is not linked to an account yet.", true);
    user.host = true; save(); render(); notify(`${user.name} can now host tasting nights.`);
  }
  function showLoginChoice() {
    state.session = null;
    render();
  }
  function demoLogin(userId = "master") {
    const user = state.users.find((entry) => entry.id === userId || entry.email === userId);
    if (!user || user.blocked) return;
    state.session = user.id;
    state.currentEventId = null;
    currentView = "lobby";
    save(); render();
  }
  // The prototype has no provider callback; these helpers expose only the local sample preview.
  window.blindvinePrototype = { demoLogin, showLoginChoice, reset: () => { localStorage.removeItem(STORE_KEY); location.reload(); } };

  // Host ordering shares the same room tab, but its controls are only visible to the host.
  const originalRenderRoom = renderRoom;
  renderRoom = function renderRoomWithHostOrdering() {
    const event = eventById();
    if (event && isHost(event) && activeRoomTab === "order") return renderOrderAdmin(event);
    return originalRenderRoom();
  };

  render();
})();
