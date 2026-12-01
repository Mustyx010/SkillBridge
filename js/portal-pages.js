const readList = (key) => {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
};

// Candidate dashboard: reflect locally saved onboarding data and provide
// working preview interactions for the benchmark tools shown on the page.
const dashboard = document.getElementById('dashboard-search-form');
if (dashboard && document.getElementById('welcome-name')) {
  const readObject = (key) => {
    try { return JSON.parse(localStorage.getItem(key) || '{}'); }
    catch { return {}; }
  };
  const account = readObject('skillbridge_user');
  const survey = readObject('skillbridge_survey');
  const surveyData = survey.data || {};
  const fullName = account.name || surveyData.fullName || 'Amaka';
  const firstName = fullName.trim().split(/\s+/)[0] || 'Candidate';
  const lastName = fullName.trim().split(/\s+/).slice(-1)[0] || '';
  document.getElementById('welcome-name').textContent = `${firstName}!`;
  document.getElementById('dashboard-user-name').textContent = `${firstName} ${lastName ? `${lastName[0]}.` : ''}`.trim();

  const trackNames = {
    'fintech-data': 'Junior Fintech Data Analyst',
    backend: 'Associate Backend Engineer',
    'growth-product': 'Growth Product Associate',
  };
  const trackName = trackNames[surveyData.track] || localStorage.getItem('skillbridgeSelectedCareer') || 'Junior Fintech Data Analyst';
  document.getElementById('target-track').textContent = trackName;
  document.getElementById('dashboard-user-track').textContent = trackName.replace(/Junior |Associate /, '');
  const salaryMin = Number(surveyData.payMin) || 250000;
  const salaryMax = Number(surveyData.payMax) || 350000;
  const payApi = window.SkillBridgeApi;
  const payCode = payApi?.currencyOf ? payApi.currencyOf(surveyData.payCurrency) : 'NGN';
  document.getElementById('target-salary').textContent = payCode === 'NGN' || !payApi?.formatMoney
    ? `₦${Math.round(salaryMin / 1000)}k–₦${Math.round(salaryMax / 1000)}k/mo target range`
    : `${payApi.formatMoney(salaryMin, payCode, { compact: true })}–${payApi.formatMoney(salaryMax, payCode, { compact: true })}/mo target range`;
  const verifiedInstitution = surveyData.institution || '';
  if (verifiedInstitution) {
    const verificationBadge = document.getElementById('verification-badge');
    const icon = document.createElement('i');
    icon.className = 'ph ph-seal-check';
    icon.setAttribute('aria-hidden', 'true');
    verificationBadge.replaceChildren(icon, document.createTextNode(` ${verifiedInstitution} Verified`));
  } else {
    document.getElementById('verification-badge').textContent = 'Profile verification pending';
  }

  const sidebar = document.getElementById('dashboard-sidebar');
  const sidebarBackdrop = document.getElementById('sidebar-backdrop');
  const sidebarToggle = document.getElementById('dashboard-menu-button');
  const toggleSidebar = (open) => {
    sidebar.classList.toggle('-translate-x-full', !open);
    sidebarBackdrop.classList.toggle('hidden', !open);
    sidebarToggle.setAttribute('aria-expanded', String(open));
    sidebarToggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  };
  sidebarToggle.addEventListener('click', () => toggleSidebar(sidebarToggle.getAttribute('aria-expanded') !== 'true'));
  sidebarBackdrop.addEventListener('click', () => toggleSidebar(false));
  sidebar.addEventListener('click', (event) => { if (event.target.closest('a')) toggleSidebar(false); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') toggleSidebar(false); });

  const searchForm = document.getElementById('dashboard-search-form');
  const searchInput = document.getElementById('dashboard-search');
  const results = document.getElementById('dashboard-search-results');
  const searchable = [
    ['Junior Fintech Data Analyst', 'SQL, fintech, analyst, Moniepoint'],
    ['Associate Analytics Engineer', 'Python, Pandas, data, Moniepoint'],
    ['Growth Analytics Associate', 'cohort, growth, analytics, PiggyVest'],
    ['60-Day Accelerated Roadmap', 'capstone, sprint, SQL'],
    ['Skill Gap Analysis', 'skills, benchmark, CV, profile'],
  ];
  const goToSearch = (query) => { window.location.href = `opportunities.html?q=${encodeURIComponent(query)}`; };
  const renderSuggestions = () => {
    const query = searchInput.value.trim().toLowerCase();
    if (!query) { results.classList.add('hidden'); return; }
    const matches = searchable.filter(([title, terms]) => `${title} ${terms}`.toLowerCase().includes(query)).slice(0, 5);
    results.replaceChildren();
    if (!matches.length) {
      const empty = document.createElement('p');
      empty.className = 'px-3 py-2 text-xs text-[#81798B]';
      empty.textContent = 'No matching roles or skills. Press Enter to search all opportunities.';
      results.append(empty);
    } else {
      matches.forEach(([title, terms]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'flex w-full flex-col rounded-lg px-3 py-2 text-left hover:bg-[#F5F0FD]';
        const label = document.createElement('span'); label.className = 'text-xs font-semibold'; label.textContent = title;
        const hint = document.createElement('span'); hint.className = 'text-[10px] text-[#81798B]'; hint.textContent = terms;
        button.append(label, hint);
        button.addEventListener('click', () => {
          if (title.includes('Roadmap')) window.location.href = 'roadmap.html';
          else if (title.includes('Skill Gap')) window.location.href = 'skill-gap.html';
          else goToSearch(title);
        });
        results.append(button);
      });
    }
    results.classList.remove('hidden');
  };
  searchInput.addEventListener('input', renderSuggestions);
  searchForm.addEventListener('submit', (event) => { event.preventDefault(); if (searchInput.value.trim()) goToSearch(searchInput.value.trim()); });
  document.addEventListener('click', (event) => { if (!searchForm.contains(event.target)) results.classList.add('hidden'); });

  const infoDialog = document.getElementById('dashboard-message-dialog');
  const showMessage = (message, title = 'SkillBridge update') => {
    document.getElementById('dashboard-message-title').textContent = title;
    document.getElementById('dashboard-message').textContent = message;
    infoDialog.showModal();
  };
  document.querySelectorAll('[data-dashboard-message]').forEach((button) => button.addEventListener('click', () => showMessage(button.dataset.dashboardMessage)));
  document.querySelectorAll('[data-close-message]').forEach((button) => button.addEventListener('click', () => infoDialog.close()));
  infoDialog.addEventListener('click', (event) => { if (event.target === infoDialog) infoDialog.close(); });

  const updateDashboardSetup = () => {
    const setup = {
      profile: Boolean(survey.completed),
      cv: Boolean(localStorage.getItem('skillbridgeUploadedCvName')),
      roadmap: Boolean(localStorage.getItem('skillbridgeRoadmapActivated')),
      portfolio: Boolean(localStorage.getItem('skillbridgePortfolioConnected')),
    };
    const completed = Object.values(setup).filter(Boolean).length;
    document.getElementById('setup-count').textContent = `(${completed} of 4)`;
    document.getElementById('setup-percent').textContent = `${Math.round(completed / 4 * 100)}%`;
    document.getElementById('setup-progress').style.width = `${completed / 4 * 100}%`;
    document.querySelectorAll('.setup-item').forEach((item) => {
      const done = setup[item.dataset.setup];
      const icon = item.querySelector('.setup-icon');
      if (done) {
        icon.className = 'setup-icon ph ph-check-circle text-base text-[#731F94]';
        item.classList.add('text-[#81798B]'); item.classList.remove('bg-[#F6F0FF]', 'font-semibold', 'text-[#731F94]');
      } else {
        icon.className = 'setup-icon ph ph-circle text-base text-[#C8BED5]';
        item.classList.remove('text-[#81798B]');
      }
    });
    const cvPresent = setup.cv;
    const parsedCount = document.getElementById('parsed-count');
    parsedCount.textContent = cvPresent ? '14 parsed' : 'Awaiting CV';
    const extractedCards = document.getElementById('extracted-skill-cards');
    const validationCallout = document.getElementById('validate-skills-callout');
    extractedCards.classList.toggle('hidden', !cvPresent);
    validationCallout.classList.toggle('hidden', cvPresent);
    if (!cvPresent) {
      validationCallout.innerHTML = '<p class="text-[9px] text-[#4A4455]"><i class="ph ph-file-arrow-up text-[#731F94]"></i> Upload your CV to populate your extracted strengths, tools, and track gaps.</p><a href="cv-upload.html" class="shrink-0 text-[10px] font-bold text-[#731F94]">Upload CV <i class="ph ph-arrow-right"></i></a>';
    }
  };
  updateDashboardSetup();

  document.getElementById('notifications-button').addEventListener('click', () => showMessage('You’re all caught up. We’ll show interview and cohort updates here.', 'Notifications'));
  document.querySelectorAll('[data-coach-question]').forEach((button) => button.addEventListener('click', () => {
    const responses = {
      'skill-gaps': 'Your strongest base is econometrics and financial modeling. Focus your capstone on dbt and payment data to demonstrate those skills.',
      capstone: 'The accelerated capstone is planned across 60 days, with the first SQL sprint taking about 15 days at roughly 10 hours per week.',
      salary: 'Your selected entry-level fintech analyst target is ₦250k–₦350k gross per month. Compare current roles before setting a final expectation.',
    };
    document.getElementById('coach-message').textContent = responses[button.dataset.coachQuestion];
  }));

  const joinButton = document.getElementById('join-cohort');
  const renderJoinState = () => {
    const joined = localStorage.getItem('skillbridgeStudyCircleJoined') === 'true';
    joinButton.innerHTML = joined ? '<i class="ph ph-check-circle"></i><span>Joined Study Circle</span>' : '<i class="ph ph-users-three"></i><span>Join Study Circle</span>';
    joinButton.setAttribute('aria-pressed', String(joined));
  };
  joinButton.addEventListener('click', () => {
    const joined = localStorage.getItem('skillbridgeStudyCircleJoined') === 'true';
    localStorage.setItem('skillbridgeStudyCircleJoined', String(!joined));
    renderJoinState();
    showMessage(!joined ? 'You joined the Lekki-Yaba Analyst Cohort. Cohort invites are shown here in the prototype.' : 'You left the study circle.', 'Study Circle');
  });
  renderJoinState();

  document.querySelectorAll('.role-apply').forEach((button) => button.addEventListener('click', () => {
    showMessage(`The ${button.dataset.role} preview is ready. Recruiter applications are not connected in this prototype.`, 'Opportunity preview');
  }));

  document.querySelectorAll('a[href="roadmap.html"]').forEach((link) => link.addEventListener('click', () => localStorage.setItem('skillbridgeRoadmapActivated', 'true')));
}

// Candidate dashboard: remember completed priorities and the selected track.
const selectedCareerLabel = document.getElementById('selected-career');
if (selectedCareerLabel) {
  selectedCareerLabel.textContent = localStorage.getItem('skillbridgeSelectedCareer') || 'Choose a pathway to personalize your dashboard';
  const gapChecks = [...document.querySelectorAll('.gap-check')];
  const completedGaps = new Set(readList('skillbridgeGapPriorities'));
  const updateGapProgress = () => {
    localStorage.setItem('skillbridgeGapPriorities', JSON.stringify(gapChecks.filter((item) => item.checked).map((item) => item.dataset.gap)));
    const total = gapChecks.filter((item) => item.checked).length;
    document.getElementById('gap-progress-text').textContent = `${total} of ${gapChecks.length} priorities complete`;
  };
  gapChecks.forEach((item) => {
    item.checked = completedGaps.has(item.dataset.gap);
    item.addEventListener('change', updateGapProgress);
  });
  updateGapProgress();
}

// Roadmap: keep milestone completion between visits and calculate progress.
const roadmapChecks = [...document.querySelectorAll('.roadmap-check')];
if (roadmapChecks.length) {
  const completeTasks = new Set(readList('skillbridgeRoadmapTasks'));
  const progressLabel = document.getElementById('roadmap-progress-label');
  const progressPercent = document.getElementById('roadmap-progress-percent');
  const progressBar = document.getElementById('roadmap-progress-bar');
  const updateRoadmap = () => {
    const complete = roadmapChecks.filter((item) => item.checked).map((item) => item.dataset.task);
    localStorage.setItem('skillbridgeRoadmapTasks', JSON.stringify(complete));
    const percent = Math.round((complete.length / roadmapChecks.length) * 100);
    progressLabel.textContent = `${complete.length} of ${roadmapChecks.length} milestones complete`;
    progressPercent.textContent = `${percent}%`;
    progressBar.style.width = `${percent}%`;
  };
  roadmapChecks.forEach((item) => {
    item.checked = completeTasks.has(item.dataset.task);
    item.addEventListener('change', updateRoadmap);
  });
  document.getElementById('reset-roadmap').addEventListener('click', () => {
    roadmapChecks.forEach((item) => { item.checked = false; });
    updateRoadmap();
  });
  updateRoadmap();
}

// Opportunities: filter by role text/location and persist saved openings.
const opportunityForm = document.getElementById('opportunity-filters');
if (opportunityForm && !document.getElementById('opportunity-list')) {
  const cards = [...document.querySelectorAll('.opportunity-card')];
  const search = document.getElementById('opportunity-search');
  const location = document.getElementById('location-filter');
  const status = document.getElementById('opportunity-status');
  const savedRoles = new Set(readList('skillbridgeSavedRoles'));
  const savedCount = document.getElementById('saved-count');
  const initialQuery = new URLSearchParams(window.location.search).get('q') || '';
  search.value = initialQuery;
  const updateSaved = () => {
    localStorage.setItem('skillbridgeSavedRoles', JSON.stringify([...savedRoles]));
    savedCount.textContent = savedRoles.size;
    document.querySelectorAll('.save-opportunity').forEach((button) => {
      const role = button.closest('.opportunity-card').dataset.role;
      const saved = savedRoles.has(role);
      button.textContent = saved ? 'Saved' : 'Save role';
      button.setAttribute('aria-pressed', String(saved));
      button.classList.toggle('bg-[#731F94]', saved);
      button.classList.toggle('text-white', saved);
    });
  };
  const filterRoles = () => {
    const query = search.value.trim().toLowerCase();
    const place = location.value;
    let shown = 0;
    cards.forEach((card) => {
      const matchesText = `${card.dataset.role} ${card.dataset.company} ${card.dataset.eligibility || ''} ${card.textContent}`.toLowerCase().includes(query);
      const matchesLocation = place === 'all' || card.dataset.location === place || (place === 'nysc' && card.dataset.eligibility === 'nysc') || (place === 'flexible' && ['hybrid', 'remote'].includes(card.dataset.location));
      card.hidden = !(matchesText && matchesLocation);
      if (!card.hidden) shown += 1;
    });
    document.getElementById('opportunity-count').textContent = shown;
    status.textContent = shown ? `Showing ${shown} matched ${shown === 1 ? 'role' : 'roles'}.` : 'No roles match those filters. Try another title or location.';
  };
  cards.forEach((card) => {
    const button = card.querySelector('.save-opportunity');
    if (!button) return;
    button.addEventListener('click', () => {
      const role = card.dataset.role;
      if (savedRoles.has(role)) savedRoles.delete(role);
      else savedRoles.add(role);
      updateSaved();
    });
  });
  opportunityForm.addEventListener('submit', (event) => { event.preventDefault(); filterRoles(); });
  search.addEventListener('input', filterRoles);
  location.addEventListener('change', filterRoles);
  updateSaved();
  filterRoles();
}

// Learning page: personalized recommendations and progress from the account.
const resourceList = document.getElementById('resource-list');
if (resourceList) {
  const status = document.getElementById('resource-status');
  const search = document.getElementById('resource-search');
  let activeFilter = 'all';
  const apiSection = document.createElement('section');
  apiSection.className = 'rounded-2xl bg-white p-5 shadow-sm sm:p-6';
  apiSection.setAttribute('aria-labelledby', 'api-recommendations-title');
  const apiTitle = document.createElement('h2');
  apiTitle.id = 'api-recommendations-title';
  apiTitle.className = 'text-lg font-bold text-[#731F94]';
  apiTitle.textContent = 'Recommended learning from your profile';
  const apiStatus = document.createElement('p');
  apiStatus.className = 'mt-2 text-xs text-[#625B6D]';
  apiStatus.setAttribute('role', 'status');
  const apiCards = document.createElement('div');
  apiCards.className = 'mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3';
  apiSection.append(apiTitle, apiStatus, apiCards);
  status?.after(apiSection);
  let apiRecommendationCards = [];
  let progressByRecommendation = new Map();
  let currentRecommendations = [];
  let recommendationsLoaded = false;

  let currentCourses = [];

  // The server returns courses separately. Only other recommendations support progress.
  const updateLearningSummary = () => {
    const trackable = currentRecommendations.length;
    const total = trackable + currentCourses.length;
    const done = currentRecommendations.filter((item) => progressByRecommendation.get(item.id)?.status === 'completed').length;
    const percent = trackable ? Math.round((done / trackable) * 100) : 0;
    const totalEl = document.getElementById('recommendation-count');
    const doneEl = document.getElementById('completed-module-count');
    const percentEl = document.getElementById('module-progress-percent');
    const ringEl = document.getElementById('module-progress-ring');
    if (totalEl) totalEl.textContent = recommendationsLoaded ? `${total} ${total === 1 ? 'resource' : 'resources'}` : '—';
    if (doneEl) doneEl.textContent = recommendationsLoaded && trackable ? `${done} of ${trackable}` : '—';
    if (percentEl) percentEl.textContent = `${percent}%`;
    if (ringEl) ringEl.style.background = `conic-gradient(#731f94 ${percent * 3.6}deg, #f0e9ff 0deg)`;
  };

  const filterResources = () => {
    const query = search?.value.trim().toLowerCase() || '';
    let visibleCount = 0;
    apiRecommendationCards.forEach((card) => {
      const matchesCategory = activeFilter === 'all' || card.dataset.category === activeFilter;
      const matchesQuery = !query || card.textContent.toLowerCase().includes(query);
      card.hidden = !matchesCategory || !matchesQuery;
      if (!card.hidden) visibleCount += 1;
    });
    if (status && query && visibleCount === 0) status.textContent = 'No learning opportunities match your search.';
    else if (status && query) status.textContent = `${visibleCount} ${visibleCount === 1 ? 'opportunity' : 'opportunities'} found.`;
  };
  document.querySelectorAll('.resource-filter').forEach((button) => {
    button.addEventListener('click', () => {
      activeFilter = button.dataset.resourceFilter || 'all';
      document.querySelectorAll('.resource-filter').forEach((item) => {
        const active = item === button;
        item.setAttribute('aria-pressed', String(active));
        item.classList.toggle('bg-[#731F94]', active);
        item.classList.toggle('text-white', active);
        item.classList.toggle('bg-white', !active);
      });
      filterResources();
    });
  });
  search?.addEventListener('input', filterResources);
  document.getElementById('development-search-form')?.addEventListener('submit', (event) => event.preventDefault());
  filterResources();

  // Filter buttons are broad topics. Anything else appears only under "All Materials".
  const learningCategory = (text) => {
    const value = text.toLowerCase();
    if (/backend|engineering|software|development/.test(value)) return 'backend';
    if (/product|growth/.test(value)) return 'product';
    if (/data|analytics|sql/.test(value)) return 'data';
    return 'other';
  };

  const makeElement = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  };

  const safeLink = (url) => {
    try {
      const parsed = new URL(url);
      return ['http:', 'https:'].includes(parsed.protocol) ? parsed.href : '';
    } catch {
      return '';
    }
  };

  const renderCourses = (courses) => {
    courses.forEach((course) => {
      const card = makeElement('article', 'api-recommendation rounded-xl bg-[#F8F4FF] p-4');
      card.dataset.category = learningCategory(`${course.category || ''} ${course.title || ''}`);
      card.append(
        makeElement('p', 'text-[10px] font-bold uppercase tracking-wide text-[#731F94]', ['Course', course.difficulty].filter(Boolean).join(' • ')),
        makeElement('h3', 'mt-2 text-sm font-bold', course.title || 'Recommended course'),
      );
      if (course.providerName) card.append(makeElement('p', 'mt-1 text-[10px] font-semibold text-[#81798B]', course.providerName));
      card.append(makeElement('p', 'mt-1 text-xs leading-5 text-[#625B6D]', course.description || ''));
      if (course.recommendationReasons?.length) {
        card.append(makeElement('p', 'mt-2 text-xs leading-5 text-[#731F94]', `Why suggested: ${course.recommendationReasons.join('. ')}.`));
      }

      const url = safeLink(course.externalUrl);
      if (url) {
        const actions = makeElement('div', 'mt-3 flex flex-wrap items-center gap-2');
        const link = makeElement('a', 'rounded-lg bg-white px-3 py-2 text-xs font-semibold text-[#731F94]', 'Open course');
        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        actions.append(link);
        card.append(actions);
      }

      if (course.modules?.length) {
        const outline = makeElement('details', 'mt-3 text-xs leading-5 text-[#625B6D]');
        outline.append(makeElement('summary', 'cursor-pointer font-semibold text-[#731F94]', 'View course outline'));
        course.modules.forEach((module) => {
          outline.append(makeElement('h4', 'mt-3 font-bold text-[#181445]', module.title));
          (module.lessons || []).forEach((lesson) => {
            outline.append(
              makeElement('p', 'mt-2 font-semibold', lesson.title),
              makeElement('p', '', lesson.content || lesson.description || ''),
            );
          });
        });
        card.append(outline);
      }

      apiCards.append(card);
      apiRecommendationCards.push(card);
    });
  };

  const renderApiRecommendations = (recommendations) => {
    apiCards.replaceChildren();
    apiRecommendationCards = [];
    currentRecommendations = recommendations;
    recommendations.forEach((recommendation) => {
      const category = learningCategory(`${recommendation.skill?.category || ''} ${recommendation.skill?.name || ''}`);
      const card = document.createElement('article');
      card.className = 'api-recommendation rounded-xl bg-[#F8F4FF] p-4';
      card.dataset.category = category;
      const type = document.createElement('p');
      type.className = 'text-[10px] font-bold uppercase tracking-wide text-[#731F94]';
      type.textContent = `${recommendation.type === 'project' ? 'Project' : 'Learning resource'}${recommendation.difficulty ? ` • ${recommendation.difficulty}` : ''}`;
      const title = document.createElement('h3');
      title.className = 'mt-2 text-sm font-bold';
      title.textContent = recommendation.title || 'Recommended resource';
      const description = document.createElement('p');
      description.className = 'mt-1 text-xs leading-5 text-[#625B6D]';
      description.textContent = recommendation.description || '';
      const actions = document.createElement('div');
      actions.className = 'mt-3 flex flex-wrap items-center gap-2';
      if (recommendation.url) {
        try {
          const resourceUrl = new URL(recommendation.url);
          if (['http:', 'https:'].includes(resourceUrl.protocol)) {
            const link = document.createElement('a');
            link.className = 'rounded-lg bg-white px-3 py-2 text-xs font-semibold text-[#731F94]';
            link.href = resourceUrl.href;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.textContent = 'Open resource';
            actions.append(link);
          }
        } catch {
          apiStatus.textContent = 'One recommended resource has an invalid URL and was not linked.';
        }
      }
      const progressButton = document.createElement('button');
      progressButton.type = 'button';
      progressButton.className = 'rounded-lg bg-[#731F94] px-3 py-2 text-xs font-semibold text-white';
      actions.append(progressButton);
      card.append(type, title, description, actions);
      apiCards.append(card);
      apiRecommendationCards.push(card);

      const updateProgressButton = () => {
        const progress = progressByRecommendation.get(recommendation.id);
        progressButton.textContent = !progress
          ? 'Start learning'
          : progress.status === 'completed'
            ? 'Reopen learning'
            : 'Mark complete';
      };
      progressButton.addEventListener('click', async () => {
        progressButton.disabled = true;
        try {
          const progress = progressByRecommendation.get(recommendation.id);
          let response;
          if (!progress) {
            response = await window.SkillBridgeApi.post('/api/v1/progress', { recommendationId: recommendation.id });
          } else {
            const completed = progress.status !== 'completed';
            response = await window.SkillBridgeApi.patch(`/api/v1/progress/${encodeURIComponent(progress.id)}`, {
              status: completed ? 'completed' : 'in_progress',
              progressPercentage: completed ? 100 : 0,
            });
          }
          const record = window.SkillBridgeApi.unwrap(response);
          const nextProgress = record?.id ? record : record?.progress || record;
          if (!nextProgress?.id) throw new Error('the server did not confirm the change');
          progressByRecommendation.set(recommendation.id, nextProgress);
          updateProgressButton();
          updateLearningSummary();
          apiStatus.textContent = 'Learning progress saved to your account.';
        } catch (error) {
          console.error('Saving learning progress failed:', error);
          apiStatus.textContent = 'We couldn\u2019t save your progress. Please try again.';
        } finally {
          progressButton.disabled = false;
        }
      });
      updateProgressButton();
    });
    filterResources();
  };

  const loadApiRecommendations = async () => {
    if (!window.SkillBridgeApi.session()) {
      apiStatus.textContent = 'Sign in to load personalized recommendations and sync learning progress.';
      return;
    }
    apiStatus.textContent = 'Loading recommendations…';
    const [recommendationsResult, progressResult] = await Promise.allSettled([
      window.SkillBridgeApi.get('/api/v1/recommendations/personalized'),
      window.SkillBridgeApi.get('/api/v1/progress'),
    ]);
    if (recommendationsResult.status === 'rejected') {
      console.error('Loading recommendations failed:', recommendationsResult.reason);
      apiStatus.textContent = 'We couldn\u2019t load your recommendations right now. Please refresh the page in a moment.';
      return;
    }
    const recommendations = window.SkillBridgeApi.unwrap(recommendationsResult.value);
    if (!Array.isArray(recommendations)) {
      apiStatus.textContent = 'Recommendations could not be read. Please refresh the page to try again.';
      return;
    }
    if (progressResult.status === 'fulfilled') {
      const records = window.SkillBridgeApi.unwrap(progressResult.value);
      progressByRecommendation = new Map((Array.isArray(records) ? records : []).map((record) => [record.recommendationId, record]));
    } else {
      console.error('Loading learning progress failed:', progressResult.reason);
      apiStatus.textContent = 'Your recommendations loaded, but we couldn\u2019t load your progress. Please refresh the page.';
    }
    const courses = Array.isArray(recommendationsResult.value?.courses) ? recommendationsResult.value.courses : [];
    currentCourses = courses;
    renderApiRecommendations(recommendations);
    renderCourses(courses);
    filterResources();
    recommendationsLoaded = true;
    updateLearningSummary();
    const total = recommendations.length + courses.length;
    const hasCareerTarget = Boolean(
      recommendationsResult.value?.targetRole || recommendationsResult.value?.missingSkills?.length,
    );
    if (!total) {
      apiStatus.textContent = hasCareerTarget
        ? 'We don\u2019t have courses for your target role yet.'
        : 'No recommendations yet. Upload and analyze your CV to get learning recommendations based on your skill gaps.';
    }
    else if (progressResult.status === 'fulfilled') {
      apiStatus.textContent = `${total} ${total === 1 ? 'recommendation' : 'recommendations'} for you.${courses.length ? ' Progress tracking for courses isn\u2019t available yet.' : ''}`;
    }
  };
  loadApiRecommendations();
}

const sharedSidebar = document.getElementById('dashboard-sidebar');
if (sharedSidebar && !document.getElementById('welcome-name')) {
  const sidebarBackdrop = document.getElementById('sidebar-backdrop');
  const sidebarToggle = document.getElementById('dashboard-menu-button');
  if (sidebarBackdrop && sidebarToggle) {
    const toggleSidebar = (open) => {
      sharedSidebar.classList.toggle('-translate-x-full', !open);
      sidebarBackdrop.classList.toggle('hidden', !open);
      sidebarToggle.setAttribute('aria-expanded', String(open));
      sidebarToggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    };
    sidebarToggle.addEventListener('click', () => toggleSidebar(sidebarToggle.getAttribute('aria-expanded') !== 'true'));
    sidebarBackdrop.addEventListener('click', () => toggleSidebar(false));
    sharedSidebar.addEventListener('click', (event) => { if (event.target.closest('a')) toggleSidebar(false); });
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape') toggleSidebar(false); });
  }
  const account = (() => {
    try { return JSON.parse(localStorage.getItem('skillbridge_user') || '{}'); }
    catch { return {}; }
  })();
  const survey = (() => {
    try { return JSON.parse(localStorage.getItem('skillbridge_survey') || '{}'); }
    catch { return {}; }
  })();
  const fullName = survey?.data?.fullName || account?.name || 'Candidate';
  const nameParts = fullName.trim().split(/\s+/);
  const trackName = document.getElementById('track-user-name') || document.getElementById('topbar-user-name');
  if (trackName) trackName.textContent = `${nameParts[0]} ${nameParts.length > 1 ? `${nameParts[nameParts.length - 1][0]}.` : ''}`.trim();
}

const capstoneFilter = document.getElementById('capstone-filter');
if (capstoneFilter) {
  const projects = [...document.querySelectorAll('.capstone-project')];
  const emptyState = document.getElementById('capstone-empty');
  capstoneFilter.addEventListener('change', () => {
    let visible = 0;
    projects.forEach((project) => {
      project.hidden = capstoneFilter.value !== 'all' && project.dataset.track !== capstoneFilter.value;
      if (!project.hidden) visible += 1;
    });
    emptyState.classList.toggle('hidden', visible > 0);
  });
}

const sandboxRunButton = document.getElementById('run-sandbox-query');
if (sandboxRunButton) {
  sandboxRunButton.addEventListener('click', () => {
    const results = document.getElementById('sandbox-result');
    results.replaceChildren();
    const notice = document.createElement('p');
    notice.className = 'mb-3 text-[10px] font-semibold text-[#81798B]';
    notice.textContent = 'Preview rows only — this prototype does not execute SQL.';
    const table = document.createElement('table');
    table.className = 'w-full text-left text-[10px]';
    table.innerHTML = '<thead class="text-[#81798B]"><tr><th class="px-2 py-1">route_id</th><th class="px-2 py-1">trips</th></tr></thead><tbody><tr class="border-t border-[#EEE7F7]"><td class="px-2 py-2">BRT-03</td><td class="px-2 py-2">12,480</td></tr><tr class="border-t border-[#EEE7F7]"><td class="px-2 py-2">BRT-01</td><td class="px-2 py-2">10,216</td></tr><tr class="border-t border-[#EEE7F7]"><td class="px-2 py-2">BRT-07</td><td class="px-2 py-2">8,904</td></tr></tbody>';
    results.append(notice, table);
    results.classList.remove('hidden');
  });
}
