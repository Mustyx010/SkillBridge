// Capstone Projects: recommendations come from GET /api/v1/projects/recommendations.
// The backend has no endpoint for saving which project a user started, so that
// choice and its progress are kept in this browser (see "Saved in this browser").

const api = window.SkillBridgeApi;

const LEGACY_KEY = 'skillbridge_capstone';
const session = api?.session?.();
const STORAGE_KEY = `${LEGACY_KEY}_v2_${session?.user?.id || session?.user?.email || 'user'}`;

const LEVEL_LABELS = {
  excellent: 'Excellent match',
  good: 'Good match',
  growth_opportunity: 'Growth opportunity',
};

const LEVEL_STYLES = {
  excellent: 'bg-emerald-50 text-emerald-700',
  good: 'bg-[#EBDDFF] text-[#51249A]',
  growth_opportunity: 'bg-amber-50 text-amber-700',
};

const DIFFICULTY_STYLES = {
  beginner: 'bg-emerald-50 text-emerald-700',
  intermediate: 'bg-purple-100 text-purple-700',
  advanced: 'bg-rose-100 text-rose-700',
};

const DIFFICULTY_ORDER = { beginner: 0, intermediate: 1, advanced: 2 };

const $ = (id) => document.getElementById(id);

const el = (tag, className = '', text = '') => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};

const cap = (value) =>
  typeof value === 'string' && value ? value[0].toUpperCase() + value.slice(1) : '';

// -------------------------------------------------------------
// Saved state (this browser only)
// -------------------------------------------------------------

const readState = () => {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
};

// Notes and links from the old single-project workspace, used once so a
// returning user does not lose them when they start their first project.
const readLegacy = () => {
  try {
    const value = JSON.parse(localStorage.getItem(LEGACY_KEY) || '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const { repo = '', dataset = '', notes = '' } = value;
    return repo || dataset || notes ? { repo, dataset, notes } : null;
  } catch {
    return null;
  }
};

let state = readState();
if (!state.projects || typeof state.projects !== 'object') state.projects = {};

let saveFailed = false;

const persist = () => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    saveFailed = false;
    return true;
  } catch (error) {
    console.error('Unable to save capstone progress.', error);
    saveFailed = true;
    return false;
  }
};

let recommendations = [];

// -------------------------------------------------------------
// Header
// -------------------------------------------------------------

const fullName = session?.user?.fullName;
if (fullName && $('topbar-user-name')) {
  const parts = fullName.trim().split(/\s+/);
  const last = parts.length > 1 ? ` ${parts.at(-1)[0]}.` : '';
  $('topbar-user-name').textContent = `${parts[0]}${last}`;
}

const showProfile = (profile) => {
  const box = $('capstone-profile');
  box.replaceChildren();

  const chips = [
    profile?.targetJobTitle && `Target role: ${profile.targetJobTitle}`,
    profile?.careerStage && `Stage: ${profile.careerStage}`,
    profile?.industryFocus && `Industry: ${profile.industryFocus}`,
  ].filter(Boolean);

  chips.forEach((chip) =>
    box.append(el('span', 'rounded-full bg-[#F5F0FD] px-3 py-1 text-[#51249A]', chip))
  );

  box.classList.toggle('hidden', chips.length === 0);
  box.classList.toggle('flex', chips.length > 0);
};

// -------------------------------------------------------------
// Catalogue state messages
// -------------------------------------------------------------

const showState = ({ title, message, linkHref, linkText, retry }) => {
  const box = $('catalog-state');
  box.replaceChildren(el('h3', 'text-base font-bold text-[#181445]', title));
  if (message) box.append(el('p', 'mt-1', message));

  if (linkHref) {
    const link = el('a', 'mt-3 inline-flex font-semibold text-[#731F94] underline', linkText);
    link.href = linkHref;
    box.append(link);
  }

  if (retry) {
    const button = el(
      'button',
      'mt-3 inline-flex rounded-lg bg-[#731F94] px-3 py-2 text-xs font-semibold text-white hover:bg-[#8F08B8]',
      'Try again'
    );
    button.type = 'button';
    button.addEventListener('click', retry);
    box.append(button);
  }

  box.classList.remove('hidden');
  $('catalog-list').replaceChildren();
  $('catalog-list').setAttribute('aria-busy', 'false');
  $('catalog-count').textContent = '';
};

const hideState = () => $('catalog-state').classList.add('hidden');

// -------------------------------------------------------------
// Project cards
// -------------------------------------------------------------

const skillChips = (label, skills, chipClass) => {
  const wrap = el('div', 'mt-3');
  wrap.append(el('p', 'text-[10px] font-bold uppercase tracking-wide text-[#81798B]', label));
  const row = el('div', 'mt-1 flex flex-wrap gap-1.5');
  skills.forEach((skill) => row.append(el('span', `rounded-full px-2 py-1 text-[10px] font-semibold ${chipClass}`, skill)));
  wrap.append(row);
  return wrap;
};

const detailBlock = (project) => {
  const block = el('div', 'mt-4 rounded-xl bg-[#F8F4FF] p-4 text-xs leading-5 text-[#4A4455]');

  if (project.instructions) {
    block.append(el('p', 'text-[10px] font-bold uppercase tracking-wide text-[#81798B]', 'What to build'));
    block.append(el('p', 'mt-1', project.instructions));
  }

  const deliverables = Array.isArray(project.deliverables) ? project.deliverables : [];
  if (deliverables.length) {
    block.append(el('p', 'mt-3 text-[10px] font-bold uppercase tracking-wide text-[#81798B]', 'Deliverables'));
    const list = el('ul', 'mt-1 list-disc space-y-0.5 pl-4');
    deliverables.forEach((item) => list.append(el('li', '', item)));
    block.append(list);
  }

  if (!block.children.length) block.append(el('p', '', 'No further details were provided for this project.'));
  return block;
};

const startProject = (project) => {
  const deliverables = Array.isArray(project.deliverables) ? project.deliverables : [];
  const existing = state.projects[project.id];

  if (!existing) {
    const legacy = !state.legacyUsed ? readLegacy() : null;
    state.projects[project.id] = { repo: '', dataset: '', notes: '', done: [], ...(legacy || {}) };
    if (legacy) state.legacyUsed = true;
  }

  state.activeId = project.id;
  // Keep a copy so the workspace still opens if recommendations fail to load.
  state.snapshot = {
    id: project.id,
    title: project.title,
    description: project.description,
    difficulty: project.difficulty,
    projectType: project.projectType,
    estimatedHours: project.estimatedHours,
    instructions: project.instructions,
    deliverables,
  };

  persist();
  renderActive();
  renderCatalog();
  $('active-project').scrollIntoView({ behavior: 'smooth', block: 'start' });
  $('active-project').focus({ preventScroll: true });
};

const buildCard = (project) => {
  const rec = project.recommendation || {};
  const isActive = state.activeId === project.id;

  const card = el('article', `flex flex-col rounded-2xl bg-white p-5 shadow-sm ${isActive ? 'ring-2 ring-[#731F94]' : ''}`);
  card.dataset.projectId = project.id;

  const top = el('div', 'flex flex-wrap items-center justify-between gap-2');
  top.append(
    el('span', `rounded-full px-2 py-1 text-[10px] font-bold uppercase ${DIFFICULTY_STYLES[project.difficulty] || 'bg-slate-100 text-slate-700'}`, project.difficulty || 'project'),
    el('span', `rounded-full px-2 py-1 text-[10px] font-bold ${LEVEL_STYLES[rec.matchLevel] || 'bg-slate-100 text-slate-700'}`,
      `${typeof rec.matchPercentage === 'number' ? `${rec.matchPercentage}% · ` : ''}${LEVEL_LABELS[rec.matchLevel] || 'Match'}`)
  );

  const title = el('h3', 'mt-3 text-base font-bold leading-6', project.title);
  const meta = el('p', 'mt-1 text-[11px] font-semibold text-[#81798B]',
    [project.category, cap(project.projectType), project.estimatedHours ? `about ${project.estimatedHours} hours` : '']
      .filter(Boolean).join(' · '));
  const description = el('p', 'mt-2 text-xs leading-5 text-[#625B6D]', project.description);

  card.append(top, title, meta, description);

  const matched = Array.isArray(rec.matchedSkills) ? rec.matchedSkills : [];
  const building = Array.isArray(rec.developmentSkills) ? rec.developmentSkills : [];
  if (matched.length) card.append(skillChips('Skills you already have', matched, 'bg-emerald-50 text-emerald-700'));
  if (building.length) card.append(skillChips("Skills you'll build", building, 'bg-[#F4EFFF] text-[#731F94]'));

  const details = detailBlock(project);
  details.hidden = true;
  details.id = `details-${project.id}`;
  card.append(details);

  const actions = el('div', 'mt-auto flex flex-wrap gap-2 pt-4');

  const toggle = el('button', 'rounded-lg bg-[#F4EFFF] px-3 py-2.5 text-xs font-semibold text-[#731F94] hover:bg-[#EBDDFF]', 'View details');
  toggle.type = 'button';
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', details.id);
  toggle.addEventListener('click', () => {
    details.hidden = !details.hidden;
    toggle.setAttribute('aria-expanded', String(!details.hidden));
    toggle.textContent = details.hidden ? 'View details' : 'Hide details';
  });

  const start = el('button',
    isActive
      ? 'rounded-lg bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-700'
      : 'rounded-lg bg-[#731F94] px-3 py-2.5 text-xs font-semibold text-white hover:bg-[#8F08B8]',
    isActive ? 'Working on this' : 'Start this project');
  start.type = 'button';
  start.disabled = isActive;
  if (!isActive) {
    start.addEventListener('click', () => {
      if (state.activeId && state.activeId !== project.id &&
          !window.confirm('Switch to this project? Your progress on the current one stays saved in this browser.')) return;
      startProject(project);
    });
  }

  actions.append(toggle, start);
  card.append(actions);
  return card;
};

const visibleProjects = () => {
  const query = $('catalog-search').value.trim().toLowerCase();
  const difficulty = $('catalog-difficulty').value;
  const type = $('catalog-type').value;
  const sort = $('catalog-sort').value;

  const list = recommendations.filter((project) => {
    if (difficulty !== 'all' && project.difficulty !== difficulty) return false;
    if (type !== 'all' && project.projectType !== type) return false;
    if (!query) return true;

    const skills = [
      ...(project.recommendation?.matchedSkills || []),
      ...(project.recommendation?.developmentSkills || []),
    ];
    return [project.title, project.description, project.category, ...skills]
      .filter(Boolean).join(' ').toLowerCase().includes(query);
  });

  const match = (p) => p.recommendation?.matchPercentage ?? 0;

  list.sort((a, b) => {
    if (sort === 'shortest') return (a.estimatedHours || 0) - (b.estimatedHours || 0) || match(b) - match(a);
    if (sort === 'longest') return (b.estimatedHours || 0) - (a.estimatedHours || 0) || match(b) - match(a);
    return match(b) - match(a) || (DIFFICULTY_ORDER[a.difficulty] ?? 9) - (DIFFICULTY_ORDER[b.difficulty] ?? 9);
  });

  return list;
};

const renderCatalog = () => {
  const list = visibleProjects();
  const container = $('catalog-list');

  // Keep open "View details" panels open across a re-render.
  const open = new Set(
    [...container.querySelectorAll('[aria-expanded="true"]')].map((b) => b.closest('article')?.dataset.projectId)
  );

  container.replaceChildren();
  container.setAttribute('aria-busy', 'false');

  if (!list.length) {
    $('catalog-count').textContent = '';
    const box = $('catalog-state');
    box.replaceChildren(
      el('h3', 'text-base font-bold text-[#181445]', 'No projects match these filters'),
      el('p', 'mt-1', 'Try a different level or type, or clear the search.')
    );
    box.classList.remove('hidden');
    return;
  }

  hideState();

  list.forEach((project) => {
    const card = buildCard(project);
    if (open.has(project.id)) {
      card.querySelector('[aria-expanded]').click();
    }
    container.append(card);
  });

  $('catalog-count').textContent =
    `${list.length} of ${recommendations.length} projects, from the best fit for your skills down.`;
};

// -------------------------------------------------------------
// Active project workspace
// -------------------------------------------------------------

let saveTimer = null;

const isValidLink = (value) => {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
};

const labelledField = (id, label, input) => {
  const wrap = el('label', 'block text-xs font-semibold');
  wrap.htmlFor = id;
  wrap.append(label, input);
  return wrap;
};

const inputClass = 'mt-1 w-full rounded-lg bg-[#F5F0FD] px-3 py-2.5 text-xs font-normal outline-none focus:ring-2 focus:ring-[#731F94]';

const renderActive = () => {
  const section = $('active-project');
  const project = state.snapshot;
  const data = state.activeId ? state.projects[state.activeId] : null;

  if (!project || !data || project.id !== state.activeId) {
    section.classList.add('hidden');
    section.replaceChildren();
    return;
  }

  const deliverables = Array.isArray(project.deliverables) ? project.deliverables : [];
  section.classList.remove('hidden');
  section.tabIndex = -1;
  section.replaceChildren();

  const head = el('div', 'flex flex-wrap items-start justify-between gap-3');
  const titleBox = el('div', 'min-w-0');
  titleBox.append(
    el('p', 'text-[10px] font-bold uppercase tracking-wide text-[#731F94]', 'Your active project'),
  );
  const title = el('h2', 'mt-1 text-xl font-bold', project.title);
  title.id = 'active-project-title';
  titleBox.append(title);
  titleBox.append(el('p', 'mt-1 text-xs text-[#625B6D]',
    [cap(project.difficulty), cap(project.projectType), project.estimatedHours ? `about ${project.estimatedHours} hours` : ''].filter(Boolean).join(' · ')));
  if (project.description) titleBox.append(el('p', 'mt-2 max-w-2xl text-sm leading-6 text-[#625B6D]', project.description));

  const progressBox = el('div', 'w-full sm:w-56');
  const progressText = el('p', 'flex items-center justify-between text-xs font-semibold');
  const progressLabel = el('span', '', 'Deliverables done');
  const progressValue = el('span', 'font-bold text-[#731F94]');
  progressText.append(progressLabel, progressValue);
  const track = el('div', 'mt-2 h-2 overflow-hidden rounded-full bg-[#EDE7F3]');
  track.setAttribute('role', 'progressbar');
  track.setAttribute('aria-label', 'Project deliverables completed');
  track.setAttribute('aria-valuemin', '0');
  track.setAttribute('aria-valuemax', '100');
  const bar = el('div', 'h-full rounded-full bg-[#731F94] transition-all duration-300');
  track.append(bar);
  progressBox.append(progressText, track);

  head.append(titleBox, progressBox);
  section.append(head);

  const status = el('p', 'mt-4 text-xs text-[#625B6D]');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');

  const setStatus = (message, isError = false) => {
    status.textContent = message;
    status.classList.toggle('text-red-700', isError);
  };

  const updateProgress = () => {
    const done = deliverables.filter((item) => data.done.includes(item)).length;
    const percent = deliverables.length ? Math.round((done / deliverables.length) * 100) : 0;
    progressValue.textContent = deliverables.length ? `${done} of ${deliverables.length} · ${percent}%` : 'No deliverables listed';
    bar.style.width = `${percent}%`;
    track.setAttribute('aria-valuenow', String(percent));
  };

  const save = () => {
    clearTimeout(saveTimer);
    setStatus(persist() ? 'Saved in this browser.' : 'Could not save in this browser. Your changes may be lost when you leave.', saveFailed);
  };

  if (!Array.isArray(data.done)) data.done = [];

  // Deliverables checklist
  if (deliverables.length) {
    const fieldset = el('fieldset', 'mt-5');
    fieldset.append(el('legend', 'text-[10px] font-bold uppercase tracking-wide text-[#81798B]', 'Deliverables'));
    const grid = el('div', 'mt-2 grid gap-2 sm:grid-cols-2');

    deliverables.forEach((item, index) => {
      const id = `deliverable-${index}`;
      const label = el('label', 'flex cursor-pointer items-start gap-2 rounded-xl bg-[#F8F4FF] p-3 text-xs');
      label.htmlFor = id;
      const box = el('input', 'mt-0.5 h-4 w-4 accent-[#731F94]');
      box.type = 'checkbox';
      box.id = id;
      box.checked = data.done.includes(item);
      box.addEventListener('change', () => {
        data.done = box.checked
          ? [...new Set([...data.done, item])]
          : data.done.filter((value) => value !== item);
        updateProgress();
        save();
      });
      label.append(box, el('span', '', item));
      grid.append(label);
    });

    fieldset.append(grid);
    section.append(fieldset);
  }

  if (project.instructions) {
    const details = el('details', 'mt-4 rounded-xl border border-[#EEE7F7] p-4 text-xs leading-5 text-[#4A4455]');
    details.append(el('summary', 'cursor-pointer font-semibold text-[#731F94]', 'What to build'));
    details.append(el('p', 'mt-2', project.instructions));
    section.append(details);
  }

  // Links and notes
  const form = el('form', 'mt-5 grid gap-3 sm:grid-cols-2');
  form.noValidate = true;
  form.addEventListener('submit', (event) => event.preventDefault());

  const repo = el('input', inputClass);
  repo.id = 'project-repo';
  repo.type = 'url';
  repo.autocomplete = 'url';
  repo.placeholder = 'https://github.com/yourname/project';
  repo.value = data.repo || '';

  const demo = el('input', inputClass);
  demo.id = 'project-dataset';
  demo.type = 'url';
  demo.autocomplete = 'url';
  demo.placeholder = 'https://…';
  demo.value = data.dataset || '';

  const notes = el('textarea', `${inputClass} min-h-28`);
  notes.id = 'project-notes';
  notes.placeholder = 'What you built, what you learned, what is left to do…';
  notes.value = data.notes || '';

  const notesField = labelledField('project-notes', 'Notes', notes);
  notesField.className += ' sm:col-span-2';

  form.append(
    labelledField('project-repo', 'GitHub repository link', repo),
    labelledField('project-dataset', 'Live demo or dataset link (optional)', demo),
    notesField
  );
  section.append(form);

  const handleInput = () => {
    const bad = [repo, demo].find((field) => !isValidLink(field.value.trim()));

    if (bad) {
      bad.setAttribute('aria-invalid', 'true');
      setStatus('Links must start with https:// or http://. This link is not saved yet.', true);
    }

    [repo, demo].forEach((field) => {
      if (field !== bad) field.removeAttribute('aria-invalid');
    });

    data.notes = notes.value;
    if (isValidLink(repo.value.trim())) data.repo = repo.value.trim();
    if (isValidLink(demo.value.trim())) data.dataset = demo.value.trim();

    if (!bad) {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(save, 400);
    }
  };

  [repo, demo, notes].forEach((field) => field.addEventListener('input', handleInput));

  // Portfolio readiness
  const readiness = el('ul', 'mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-[#625B6D]');
  const refreshReadiness = () => {
    readiness.replaceChildren();
    [
      [Boolean(data.repo), 'Repository link added', 'Add a repository link'],
      [deliverables.length > 0 && data.done.length >= deliverables.length, 'All deliverables done', 'Finish the deliverables'],
      [Boolean(data.notes.trim()), 'Notes written', 'Write a few notes'],
    ].forEach(([ok, yes, no]) => {
      const item = el('li', 'flex items-center gap-1.5');
      const icon = el('i', ok ? 'ph ph-check-circle text-[#731F94]' : 'ph ph-circle text-[#C8BED5]');
      icon.setAttribute('aria-hidden', 'true');
      item.append(icon, el('span', '', ok ? yes : no));
      readiness.append(item);
    });
  };

  // Keep the readiness list in step with every change.
  section.querySelectorAll('input[type="checkbox"]').forEach((box) =>
    box.addEventListener('change', refreshReadiness));
  [repo, demo, notes].forEach((field) => field.addEventListener('input', refreshReadiness));

  section.append(readiness, status);

  const footer = el('div', 'mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F3EAF6] pt-4');
  footer.append(el('p', 'text-[11px] text-[#81798B]', 'Your progress is saved in this browser only. Nothing is sent for review yet.'));

  const stop = el('button', 'rounded-lg bg-[#F4EFFF] px-3 py-2.5 text-xs font-semibold text-[#731F94] hover:bg-[#EBDDFF]', 'Stop working on this project');
  stop.type = 'button';
  stop.addEventListener('click', () => {
    state.activeId = null;
    state.snapshot = null;
    persist();
    renderActive();
    renderCatalog();
  });
  footer.append(stop);
  section.append(footer);

  updateProgress();
  refreshReadiness();
};

// -------------------------------------------------------------
// Load recommendations
// -------------------------------------------------------------

const load = async () => {
  hideState();
  $('catalog-list').replaceChildren();
  $('catalog-list').setAttribute('aria-busy', 'true');
  $('catalog-count').textContent = 'Loading your recommendations…';

  if (!api?.session?.()) {
    showState({
      title: 'Sign in to see your projects',
      message: 'Project recommendations are matched to your CV analysis.',
      linkHref: 'signin.html',
      linkText: 'Sign in',
    });
    return;
  }

  try {
    const response = await api.get('/api/v1/projects/recommendations');
    const data = api.unwrap(response);

    recommendations = Array.isArray(data?.recommendations) ? data.recommendations : [];
    showProfile(data?.profile);

    if (!recommendations.length) {
      showState({
        title: 'No projects are available yet',
        message: 'The project catalogue is empty right now. Please check again later.',
      });
      return;
    }

    renderCatalog();
  } catch (error) {
    console.error('Could not load project recommendations:', error);

    if (error.status === 400) {
      showState({
        title: 'Analyze your CV to get project matches',
        message: error.message || 'Complete a skill-gap analysis before requesting project recommendations.',
        linkHref: 'cv-upload.html',
        linkText: 'Upload and analyze your CV',
      });
      return;
    }

    if (error.status === 401) {
      showState({
        title: 'Your session has ended',
        message: 'Sign in again to see your project recommendations.',
        linkHref: 'signin.html',
        linkText: 'Sign in',
      });
      return;
    }

    showState({
      title: 'Projects could not be loaded',
      message: 'Something went wrong while loading your recommendations.',
      retry: load,
    });
  }
};

['catalog-search', 'catalog-difficulty', 'catalog-type', 'catalog-sort'].forEach((id) => {
  $(id).addEventListener(id === 'catalog-search' ? 'input' : 'change', () => {
    if (recommendations.length) renderCatalog();
  });
});

$('catalog-filters').addEventListener('submit', (event) => event.preventDefault());

renderActive();
load();
