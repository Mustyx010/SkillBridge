// =====================================================
// 1. HELPERS
// =====================================================

const safeRead = (key, fallback) => {
  try {
    const value = JSON.parse(
      localStorage.getItem(key) || JSON.stringify(fallback)
    );

    return value ?? fallback;
  } catch {
    return fallback;
  }
};

// Read a field that may use camelCase or snake_case.
const getField = (object, ...keys) => {
  if (!object || typeof object !== 'object') return undefined;

  for (const key of keys) {
    if (
      object[key] !== undefined &&
      object[key] !== null &&
      object[key] !== ''
    ) {
      return object[key];
    }
  }

  return undefined;
};

// Extract an array from different API response structures.
const extractList = (value, depth = 0) => {
  if (Array.isArray(value)) return value;

  if (!value || typeof value !== 'object' || depth > 6) {
    return [];
  }

  const possibleKeys = [
    'items',
    'results',
    'opportunities',
    'matches',
    'matched_jobs',
    'data',
    'records',
  ];

  for (const key of possibleKeys) {
    if (Array.isArray(value[key])) {
      return value[key];
    }

    const result = extractList(value[key], depth + 1);

    if (result.length) {
      return result;
    }
  }

  return [];
};

// A listing with no skill lists has nothing to compare, so its stored 0 is not a score.
const isUnscored = (match) =>
  Array.isArray(match?.matchedSkills) &&
  Array.isArray(match?.missingSkills) &&
  match.matchedSkills.length === 0 &&
  match.missingSkills.length === 0;

const getMatchScore = (match) => {
  if (isUnscored(match)) return null;

  const score = getField(
    match,
    'matchPercentage',
    'match_percentage',
    'matchScore',
    'match_score',
    'score',
    'percentage'
  );

  const number = Number(score);

  return Number.isFinite(number) ? number : null;
};

const getOpportunityId = (match) => {
  const opportunity = match?.opportunity || match?.job || {};

  return String(
    getField(
      match,
      'opportunityId',
      'opportunity_id',
      'jobId',
      'job_id'
    ) ||
    getField(opportunity, 'id', 'opportunityId', 'opportunity_id') ||
    match?.id ||
    ''
  );
};

const getWorkMode = (opportunity) => {
  const value = String(
    getField(
      opportunity,
      'workMode',
      'work_mode',
      'workType',
      'work_type',
      'locationType',
      'location_type'
    ) || ''
  ).toLowerCase();

  if (value.includes('remote')) return 'remote';
  if (value.includes('hybrid')) return 'hybrid';

  if (
    value.includes('onsite') ||
    value.includes('on-site') ||
    value.includes('office')
  ) {
    return 'onsite';
  }

  return 'all';
};

// Readable names for the stored type values.
const typeLabel = (type) => {
  const labels = {
    job: 'Job',
    internship: 'Internship',
    graduate_program: 'Graduate programme',
    fellowship: 'Fellowship',
    freelance: 'Freelance',
    apprenticeship: 'Apprenticeship',
    volunteer: 'Volunteer',
    project: 'Project',
  };

  return labels[type] || type;
};

// Shown only when the listing itself says who it is open to.
const eligibilityLabel = (eligibility) => {
  const labels = {
    fresh_graduate: 'Open to fresh graduates',
    nysc: 'Open to NYSC corps members',
  };

  return labels[eligibility] || '';
};

const workModeLabel = (workMode) => {
  const labels = {
    remote: 'Remote',
    hybrid: 'Hybrid',
    onsite: 'On-site',
  };

  return labels[workMode] || 'Work mode not specified';
};

// Compares calendar dates only, using the user's local date for "today".
const closingText = (deadline) => {
  const noDate = 'No closing date listed';
  const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(deadline || ''));

  if (!parts) return noDate;

  const [year, month, day] = parts.slice(1).map(Number);
  const closing = new Date(Date.UTC(year, month - 1, day));

  // Reject impossible dates such as 31 February.
  if (
    closing.getUTCMonth() !== month - 1 ||
    closing.getUTCDate() !== day
  ) {
    return noDate;
  }

  const now = new Date();
  const today = Date.UTC(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );
  const days = Math.round((closing.getTime() - today) / 86400000);

  if (days < 0) return 'Applications closed';
  if (days === 0) return 'Closes today';

  return `Closes in ${days} ${days === 1 ? 'day' : 'days'}`;
};

const safeApplicationUrl = (url) => {
  if (!url) return '';

  try {
    const parsedUrl = new URL(url);

    if (
      parsedUrl.protocol === 'http:' ||
      parsedUrl.protocol === 'https:'
    ) {
      return parsedUrl.href;
    }
  } catch {
    return '';
  }

  return '';
};

// =====================================================
// 2. USER INFORMATION
// =====================================================

const session = window.SkillBridgeApi.session();
const profile = session?.user || {};

const survey = session
  ? safeRead('skillbridge_survey', {})
  : {};

const candidateName =
  profile.fullName ||
  profile.full_name ||
  profile.name ||
  survey.data?.fullName ||
  'Candidate';

const nameParts = candidateName.trim().split(/\s+/);

const candidateFirst = nameParts[0] || 'Candidate';
const candidateLast = nameParts.at(-1) || '';

const userNameElement = document.getElementById(
  'opportunities-user-name'
);

if (userNameElement) {
  userNameElement.textContent =
    `${candidateFirst} ${
      candidateLast && candidateLast !== candidateFirst
        ? `${candidateLast[0]}.`
        : ''
    }`;
}

// =====================================================
// 3. SIDEBAR
// =====================================================

const sidebar = document.getElementById(
  'opportunities-sidebar'
);

const backdrop = document.getElementById(
  'opportunities-backdrop'
);

const menuButton = document.getElementById(
  'opportunities-menu-button'
);

const toggleSidebar = (open) => {
  if (!sidebar || !backdrop || !menuButton) return;

  sidebar.classList.toggle('-translate-x-full', !open);
  backdrop.classList.toggle('hidden', !open);

  menuButton.setAttribute('aria-expanded', String(open));

  menuButton.setAttribute(
    'aria-label',
    open ? 'Close navigation' : 'Open navigation'
  );
};

menuButton?.addEventListener('click', () => {
  toggleSidebar(
    menuButton.getAttribute('aria-expanded') !== 'true'
  );
});

backdrop?.addEventListener('click', () => {
  toggleSidebar(false);
});

sidebar?.addEventListener('click', (event) => {
  if (event.target.closest('a')) {
    toggleSidebar(false);
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    toggleSidebar(false);
  }
});

// =====================================================
// 4. PAGE ELEMENTS
// =====================================================

let cards = [
  ...document.querySelectorAll('.opportunity-card'),
];

const searchInput = document.getElementById(
  'opportunity-search'
);

const locationFilter = document.getElementById(
  'location-filter'
);

const globalSearch = document.getElementById(
  'global-opportunity-query'
);

const filterForm = document.getElementById(
  'opportunity-filters'
);

const resultCount = document.getElementById(
  'opportunity-count'
);

const matchViewRow = document.getElementById(
  'match-view-row'
);

const matchViewLabel = document.getElementById(
  'match-view-label'
);

const matchViewToggle = document.getElementById(
  'match-view-toggle'
);

// By default only the best matches are listed: every close match, and
// always at least the 3 highest-scoring listings, whatever their score.
// The person can switch to every listing.
let showAllListings = false;

// Listings always shown in the best-match view, even with a low score.
const MIN_BEST_LISTINGS = 3;

// When on, only listings that say they are open to fresh graduates or
// NYSC corps members are shown. Off by default, so nothing is hidden.
let graduatesOnly = false;
let closeMatchCount = 0;

// The user's career goal, once known. Used to explain an empty close view.
let goalTitle = '';

// Cards in the best-match view, and whether any card has a score.
let bestViewCards = new Set();
let anyScored = false;

const cardScore = (card) => {
  const value = Number(card.dataset.fit);

  return card.dataset.fit === '—' || Number.isNaN(value)
    ? null
    : value;
};

// Close matches, topped up with the highest-scoring other listings
// until at least MIN_BEST_LISTINGS are shown. With no scores at all
// (no CV analysis yet) nothing can be ranked, so nothing is hidden.
const computeBestView = () => {
  anyScored = cards.some((card) => cardScore(card) !== null);

  if (!anyScored) {
    bestViewCards = new Set(cards);
    return;
  }

  const chosen = new Set(
    cards.filter((card) => card.dataset.relevant === 'true')
  );

  if (chosen.size < MIN_BEST_LISTINGS) {
    cards
      .filter((card) => !chosen.has(card))
      .map((card, index) => ({ card, index }))
      .sort(
        (a, b) =>
          (cardScore(b.card) ?? -1) - (cardScore(a.card) ?? -1) ||
          a.index - b.index
      )
      .slice(0, MIN_BEST_LISTINGS - chosen.size)
      .forEach(({ card }) => chosen.add(card));
  }

  bestViewCards = chosen;
};

const closeViewActive = () =>
  bestViewCards.size > 0 &&
  bestViewCards.size < cards.length &&
  !showAllListings;

const updateMatchViewControls = () => {
  if (!matchViewRow || !matchViewLabel || !matchViewToggle) {
    return;
  }

  const total = cards.length;
  const shown = bestViewCards.size;

  matchViewRow.classList.toggle('hidden', total === 0);

  if (!anyScored) {
    matchViewLabel.textContent =
      `No match scores yet. Showing all ${total} listings.`;
    matchViewToggle.hidden = true;
    return;
  }

  if (shown >= total) {
    matchViewLabel.textContent = `Showing all ${total} listings`;
    matchViewToggle.hidden = true;
    return;
  }

  matchViewToggle.hidden = false;

  if (showAllListings) {
    matchViewLabel.textContent =
      `Showing all ${total} listings`;
    matchViewToggle.textContent =
      `Show best matches only (${shown})`;
    return;
  }

  if (closeMatchCount === 0) {
    // Cards carry data-goal only when the server says whether the title
    // fits the goal. Without that, keep the plain message.
    const goalKnown = cards.some((card) => card.dataset.goal);
    const goalCount = cards.filter(
      (card) => card.dataset.goal === 'true'
    ).length;

    matchViewLabel.textContent =
      goalTitle && goalKnown && goalCount === 0
        ? `No listings with a title like "${goalTitle}" right now. Showing the ${shown} best-scoring listings of ${total}.`
        : `No close matches yet. Showing the ${shown} best-scoring listings of ${total}.`;
  } else if (shown > closeMatchCount) {
    matchViewLabel.textContent =
      `Showing ${closeMatchCount} close ${closeMatchCount === 1 ? 'match' : 'matches'} plus the best-scoring listings (${shown} of ${total})`;
  } else {
    matchViewLabel.textContent =
      `Showing ${closeMatchCount} close ${closeMatchCount === 1 ? 'match' : 'matches'} of ${total} listings`;
  }

  matchViewToggle.textContent = `Show all ${total} listings`;
};

const status = document.getElementById(
  'opportunity-status'
);

const emptyState = document.getElementById(
  'opportunity-empty'
);

const opportunityList = document.getElementById(
  'opportunity-list'
);

const initialQuery =
  new URLSearchParams(window.location.search).get('q') || '';

if (globalSearch) globalSearch.value = initialQuery;
if (searchInput) searchInput.value = initialQuery;

// =====================================================
// 5. OPPORTUNITY DETAILS ELEMENTS
// =====================================================

const detail = {
  company: document.getElementById('detail-company'),
  role: document.getElementById('detail-role'),
  closing: document.getElementById('detail-close'),
  sector: document.getElementById('detail-sector'),
  team: document.getElementById('detail-team'),
  location: document.getElementById('detail-location'),
  salary: document.getElementById('detail-salary'),
  fit: document.getElementById('detail-fit'),
  rationale: document.getElementById('detail-rationale'),
  source: document.getElementById('detail-source'),
  icon: document.getElementById('detail-company-icon'),
  apply: document.getElementById('apply-selected-role'),
};

let selectedCard = null;

// Show the details and action buttons only while a job is selected.
const setDetailVisible = (visible) => {
  document
    .getElementById('opportunity-detail')
    ?.classList.toggle('hidden', !visible);
  document
    .getElementById('opportunity-actions')
    ?.classList.toggle('hidden', !visible);
  document
    .getElementById('opportunity-detail-placeholder')
    ?.classList.toggle('hidden', visible);
};

// =====================================================
// 6. SAVED OPPORTUNITIES
// =====================================================

// The "skillbridge_" prefix means api-client.js clears this on account change.
const SAVED_KEY = 'skillbridge_savedOpportunityIds';

let savedIds = new Set(safeRead(SAVED_KEY, []));

const selectedRole = () =>
  selectedCard?.dataset.role || '';

const selectedId = () =>
  selectedCard?.dataset.opportunityId || '';

const updateSaveState = () => {
  const saved = savedIds.has(selectedId());

  const detailSave = document.getElementById('detail-save');
  const footerSave = document.getElementById(
    'save-selected-role'
  );

  if (detailSave) {
    detailSave.setAttribute('aria-pressed', String(saved));

    detailSave.setAttribute(
      'aria-label',
      saved ? 'Remove saved opening' : 'Save this opening'
    );

    detailSave.innerHTML =
      '<i class="ph ph-bookmark-simple"></i>';

    // Pale and purple classes must not be applied together.
    detailSave.classList.toggle('bg-[#731F94]', saved);
    detailSave.classList.toggle('text-white', saved);
    detailSave.classList.toggle('bg-[#F0E9FF]', !saved);
    detailSave.classList.toggle('text-[#625B6D]', !saved);
    detailSave.classList.toggle('hover:text-[#731F94]', !saved);
  }

  if (footerSave) {
    footerSave.setAttribute('aria-pressed', String(saved));

    footerSave.innerHTML = saved
      ? '<i class="ph ph-bookmark-simple"></i>Saved for Later'
      : '<i class="ph ph-bookmark-simple"></i>Save for Later';

    footerSave.classList.toggle('bg-[#731F94]', saved);
    footerSave.classList.toggle('text-white', saved);
    footerSave.classList.toggle('bg-[#F0E9FF]', !saved);
    footerSave.classList.toggle('hover:bg-[#E7DDF8]', !saved);
  }

  const savedCount = document.getElementById('saved-count');

  if (savedCount) {
    savedCount.textContent = String(savedIds.size);
  }
};

const toggleSaved = () => {
  const id = selectedId();

  if (!id) return;

  if (savedIds.has(id)) {
    savedIds.delete(id);
  } else {
    savedIds.add(id);
  }

  localStorage.setItem(
    SAVED_KEY,
    JSON.stringify([...savedIds])
  );

  updateSaveState();

  if (status) {
    status.classList.remove('sr-only');

    status.textContent =
      'Saved opportunities are stored in this browser only. They are not currently saved to your SkillBridge account.';
  }
};

document
  .getElementById('detail-save')
  ?.addEventListener('click', toggleSaved);

document
  .getElementById('save-selected-role')
  ?.addEventListener('click', toggleSaved);

// =====================================================
// 7. SELECT AN OPPORTUNITY
// =====================================================

const selectCard = (card) => {
  if (!card) return;

  selectedCard = card;
  setDetailVisible(true);

  if (detail.source) {
    detail.source.textContent = [
      card.dataset.source ? `Source: ${card.dataset.source}.` : '',
      'Check that this listing is still open before applying.',
    ].filter(Boolean).join(' ');
  }

  cards.forEach((item) => {
    const selected = item === card;

    item.setAttribute('aria-selected', String(selected));

    item.classList.toggle('border-l-4', selected);
    item.classList.toggle('border-[#731F94]', selected);

    item.classList.toggle(
      'shadow-[0_3px_14px_rgba(24,20,69,0.08)]',
      selected
    );
  });

  if (detail.company) {
    detail.company.textContent =
      card.dataset.company || 'Company not listed';
  }

  if (detail.role) {
    detail.role.textContent =
      card.dataset.role || 'Role not specified';
  }

  if (detail.closing) {
    detail.closing.textContent =
      card.dataset.close || 'No closing date listed';
  }

  if (detail.sector) {
    detail.sector.textContent =
      card.dataset.sector || 'Not specified';
  }

  if (detail.team) {
    const teamIcon = document.createElement('i');

    teamIcon.className =
      'ph ph-users-three text-[#731F94]';

    detail.team.replaceChildren(
      teamIcon,
      document.createTextNode(
        card.dataset.team || 'Not specified'
      )
    );
  }

  if (detail.location) {
    const locationIcon = document.createElement('i');

    locationIcon.className =
      'ph ph-buildings text-[#731F94]';

    detail.location.replaceChildren(
      locationIcon,
      document.createTextNode(
        card.dataset.work || 'Location not specified'
      )
    );
  }

  if (detail.salary) {
    detail.salary.textContent =
      card.dataset.salary || 'Compensation not listed';
  }

  if (detail.fit) {
    detail.fit.textContent =
      card.dataset.fit === '—'
        ? '—'
        : `${card.dataset.fit}%`;
  }

  if (detail.rationale) {
    detail.rationale.textContent =
      card.dataset.rationale || 'No match explanation available.';
  }

  // Only API opportunities should have an active application link.
  if (detail.apply) {
    if (card.dataset.apiOpportunity === 'true') {
      const applicationUrl = safeApplicationUrl(
        card.dataset.applicationUrl
      );

      if (applicationUrl) {
        detail.apply.href = applicationUrl;
        detail.apply.target = '_blank';
        detail.apply.rel = 'noopener noreferrer';

        detail.apply.classList.remove(
          'pointer-events-none',
          'opacity-50'
        );

        detail.apply.textContent = 'Apply on Employer Site';
      } else {
        detail.apply.href = '#';
        detail.apply.removeAttribute('target');
        detail.apply.removeAttribute('rel');

        detail.apply.classList.add(
          'pointer-events-none',
          'opacity-50'
        );

        detail.apply.textContent =
          'No application link available';
      }
    } else {
      detail.apply.href = '#';

      detail.apply.classList.add(
        'pointer-events-none',
        'opacity-50'
      );

      detail.apply.textContent = 'Select a live opportunity';
    }
  }

  const cardIcon = card.querySelector('.ph');

  if (detail.icon) {
    detail.icon.className = cardIcon
      ? cardIcon.className
      : 'ph ph-briefcase';
  }

  updateSaveState();
};

// =====================================================
// 8. SEARCH AND FILTERING
// =====================================================

const updateVisibleCount = () => {
  const visible = cards.filter(
    (card) => !card.hidden
  );

  if (resultCount) {
    resultCount.textContent = String(visible.length);
  }

  if (emptyState) {
    emptyState.classList.toggle(
      'hidden',
      visible.length > 0
    );
  }

  if (!visible.length) {
    selectedCard = null;
    setDetailVisible(false);

    if (cards.length && emptyState) {
      emptyState.textContent = graduatesOnly
        ? 'No listing here says it is open to fresh graduates or NYSC corps members. Turn off "Graduates & NYSC" to see every listing.'
        : closeViewActive()
          ? 'No best matches fit those filters. Choose "Show all" to search every listing.'
          : 'No roles match those filters. Try another search or location.';
    }
  } else if (!selectedCard || selectedCard.hidden) {
    selectCard(visible[0]);
  }
};

function filterOpportunityCards() {
  const query = (
    searchInput?.value || ''
  ).trim().toLowerCase();

  const location = locationFilter?.value || 'all';

  cards.forEach((card) => {
    const searchableText = [
      card.dataset.role,
      card.dataset.company,
      card.dataset.sector,
      card.dataset.work,
      card.textContent,
    ]
      .join(' ')
      .toLowerCase();

    const matchesQuery =
      !query || searchableText.includes(query);

    const workMode = card.dataset.location || 'all';

    const matchesLocation =
      location === 'all' ||
      workMode === location ||
      (
        location === 'flexible' &&
        ['hybrid', 'remote'].includes(workMode)
      );

    const matchesView =
      !closeViewActive() ||
      bestViewCards.has(card);

    const matchesEligibility =
      !graduatesOnly || Boolean(card.dataset.eligibility);

    card.hidden = !(
      matchesQuery &&
      matchesLocation &&
      matchesView &&
      matchesEligibility
    );
  });

  updateVisibleCount();
}

filterForm?.addEventListener('input', () => {
  if (globalSearch && searchInput) {
    globalSearch.value = searchInput.value;
  }

  document
    .getElementById('clear-opportunity-search')
    ?.classList.toggle(
      'hidden',
      !searchInput?.value
    );

  requestAnimationFrame(filterOpportunityCards);
});

filterForm?.addEventListener('change', () => {
  requestAnimationFrame(filterOpportunityCards);
});

filterForm?.addEventListener('submit', (event) => {
  event.preventDefault();
  filterOpportunityCards();
});

globalSearch?.addEventListener('input', () => {
  if (!searchInput) return;

  searchInput.value = globalSearch.value;

  searchInput.dispatchEvent(
    new Event('input', { bubbles: true })
  );
});

document
  .getElementById('global-opportunity-search')
  ?.addEventListener('submit', (event) => {
    event.preventDefault();
  });

document
  .getElementById('clear-opportunity-search')
  ?.addEventListener('click', () => {
    if (searchInput) searchInput.value = '';
    if (globalSearch) globalSearch.value = '';

    searchInput?.dispatchEvent(
      new Event('input', { bubbles: true })
    );
  });

// =====================================================
// 9. LOCATION FILTER CHIPS
// =====================================================

document
  .querySelectorAll('[data-location-chip]')
  .forEach((button) => {
    button.addEventListener('click', () => {
      const value = button.dataset.locationChip;

      if (locationFilter) {
        locationFilter.value =
          value === 'hybrid' ? 'flexible' : value;
      }

      document
        .querySelectorAll('[data-location-chip]')
        .forEach((item) => {
          const active = item === button;

          item.setAttribute('aria-pressed', String(active));

          item.classList.toggle('bg-[#BF39E8]', active);
          item.classList.toggle('text-white', active);
          item.classList.toggle('bg-[#F5F0FD]', !active);
        });

      locationFilter?.dispatchEvent(
        new Event('change', { bubbles: true })
      );
    });
  });

document
  .querySelectorAll('[data-eligibility-chip]')
  .forEach((button) => {
    button.addEventListener('click', () => {
      graduatesOnly = !graduatesOnly;

      button.setAttribute('aria-pressed', String(graduatesOnly));
      button.classList.toggle('bg-[#BF39E8]', graduatesOnly);
      button.classList.toggle('text-white', graduatesOnly);
      button.classList.toggle('bg-[#F5F0FD]', !graduatesOnly);

      filterOpportunityCards();
    });
  });

matchViewToggle?.addEventListener('click', () => {
  showAllListings = !showAllListings;
  updateMatchViewControls();
  filterOpportunityCards();
});

// =====================================================
// 10. INFORMATION DIALOG
// =====================================================

const dialog = document.getElementById(
  'opportunities-dialog'
);

const showInfo = (heading, message) => {
  if (!dialog) return;

  const title = document.getElementById(
    'opportunities-dialog-title'
  );

  const copy = document.getElementById(
    'opportunities-dialog-copy'
  );

  if (title) title.textContent = heading;
  if (copy) copy.textContent = message;

  if (!dialog.open) {
    dialog.showModal();
  }
};

document
  .querySelectorAll('[data-close-opportunities-dialog]')
  .forEach((button) => {
    button.addEventListener('click', () => {
      dialog?.close();
    });
  });

dialog?.addEventListener('click', (event) => {
  if (event.target === dialog) {
    dialog.close();
  }
});

// =====================================================
// 11. PREPARE LIVE OPPORTUNITY LIST
// =====================================================

if (opportunityList) {
  if (emptyState?.parentElement === opportunityList) {
    opportunityList.after(emptyState);
  }

  opportunityList.replaceChildren();
}

cards = [];
selectedCard = null;

if (resultCount) {
  resultCount.textContent = '0';
}

if (emptyState) {
  emptyState.textContent =
    'Loading live opportunities from your account…';

  emptyState.classList.remove('hidden');
}

const initialRoleBadge = document.querySelector(
  '[data-location-chip="all"]'
);

if (initialRoleBadge) {
  initialRoleBadge.textContent = 'All Roles (0)';
}

const introBadge = document.querySelector(
  'main > section .rounded-full'
);

introBadge?.classList.add('hidden');

const introCopy = document.querySelector(
  'main > section p'
);

if (introCopy) {
  introCopy.textContent =
    'Browse opportunities and see how your skills match. Check that a listing is still open before you apply.';
}

const sortingLabel = document.querySelector(
  '#opportunity-count'
)?.parentElement?.previousElementSibling;

if (sortingLabel) {
  sortingLabel.textContent = 'Opportunities';
}

if (resultCount?.parentElement) {
  resultCount.parentElement.replaceChildren(
    resultCount,
    document.createTextNode(' positions')
  );
}

// Initial detail panel
if (detail.company) {
  detail.company.textContent = 'Select an opportunity';
}

if (detail.role) {
  detail.role.textContent =
    'Live listing details will appear here.';
}

if (detail.closing) {
  detail.closing.textContent = '—';
}

if (detail.sector) {
  detail.sector.textContent = '—';
}

if (detail.team) {
  detail.team.textContent = '—';
}

if (detail.location) {
  detail.location.textContent = '—';
}

if (detail.salary) {
  detail.salary.textContent = 'Compensation not listed';
}

if (detail.fit) {
  detail.fit.textContent = 'No match score';
}

if (detail.rationale) {
  detail.rationale.textContent =
    'Select an opportunity to see its match details.';
}

if (detail.apply) {
  detail.apply.href = '#';

  detail.apply.classList.add(
    'pointer-events-none',
    'opacity-50'
  );

  detail.apply.textContent = 'Select a live opportunity';
}

let matchScores = new Map();

// =====================================================
// 12. RENDER OPPORTUNITIES FROM THE API
// =====================================================

const renderApiOpportunities = (opportunities) => {
  if (!Array.isArray(opportunities)) {
    throw new Error(
      'The opportunities list could not be read.'
    );
  }

  opportunityList?.replaceChildren();

  opportunities.forEach((opportunity) => {
    if (!opportunity || typeof opportunity !== 'object') {
      return;
    }

    const opportunityId = String(
      getField(
        opportunity,
        'id',
        'opportunityId',
        'opportunity_id'
      ) || ''
    );

    const match = matchScores.get(opportunityId);

    const title =
      getField(
        opportunity,
        'title',
        'role',
        'jobTitle',
        'job_title',
        'position'
      ) || 'Untitled role';

    const company =
      getField(
        opportunity,
        'company',
        'companyName',
        'company_name',
        'employer',
        'organization'
      ) || 'Company not listed';

    const workMode = getWorkMode(opportunity);

    const location =
      getField(
        opportunity,
        'location',
        'city',
        'locationName',
        'location_name'
      ) || '';

    const category =
      getField(
        opportunity,
        'category',
        'industry',
        'sector',
        'jobCategory',
        'job_category'
      ) || 'Opportunity';

    const opportunityType =
      getField(
        opportunity,
        'type',
        'employmentType',
        'employment_type',
        'jobType',
        'job_type'
      ) || 'Opportunity';

    const deadline = getField(
      opportunity,
      'deadline',
      'applicationDeadline',
      'application_deadline',
      'closingDate',
      'closing_date'
    );

    const salary =
      getField(
        opportunity,
        'salary',
        'salaryRange',
        'salary_range',
        'compensation'
      ) || 'Compensation not listed';

    // Check the opportunity first, then its matching record.
    const applicationUrl =
      getField(
        opportunity,
        'applicationUrl',
        'application_url',
        'applyUrl',
        'apply_url',
        'applicationLink',
        'application_link',
        'applyLink',
        'apply_link'
      ) ||
      getField(
        match,
        'applicationUrl',
        'application_url',
        'applyUrl',
        'apply_url',
        'applicationLink',
        'application_link',
        'applyLink',
        'apply_link'
      ) ||
      '';

    const requiredSkills =
      getField(
        opportunity,
        'requiredSkills',
        'required_skills',
        'skills'
      );

    const matchScore = getMatchScore(match);

    // Read the explanation from either response.
    const matchExplanation = isUnscored(match)
      ? 'This listing doesn\u2019t include enough skill details to calculate a match. Open the listing to check its requirements.'
      : getField(
        match,
        'explanation',
        'reason',
        'matchExplanation',
        'match_explanation',
        'why_good_fit',
        'description'
      ) ||
      getField(
        opportunity,
        'explanation',
        'reason',
        'matchExplanation',
        'match_explanation',
        'why_good_fit',
        'description'
      );

    const card = document.createElement('article');

    card.className =
      'opportunity-card cursor-pointer rounded-2xl bg-white p-4 transition hover:shadow-md';

    card.dataset.role = title;
    card.dataset.company = company;
    card.dataset.location = workMode;

    card.dataset.fit =
      matchScore === null ? '—' : String(matchScore);

    card.dataset.relevant =
      match?.isRelevant === true ? 'true' : 'false';

    // Empty when the server did not say (older backend).
    card.dataset.goal =
      typeof match?.isGoalMatch === 'boolean'
        ? String(match.isGoalMatch)
        : '';

    card.dataset.salary = String(salary);
    card.dataset.source = String(
      getField(opportunity, 'sourcePlatform', 'source_platform') || ''
    );

    card.dataset.work = [
      workModeLabel(workMode),
      location,
    ]
      .filter(Boolean)
      .join(' • ');

    const typeText = typeLabel(opportunityType);

    const eligibilityValue = String(
      getField(opportunity, 'eligibility') || ''
    );

    const eligibilityText = eligibilityLabel(eligibilityValue);

    card.dataset.eligibility = eligibilityText ? eligibilityValue : '';
    card.dataset.sector = category;
    card.dataset.team = [typeText, eligibilityText]
      .filter(Boolean)
      .join(' • ');
    card.dataset.close = closingText(deadline);
    card.dataset.opportunityId = opportunityId;
    card.dataset.applicationUrl = applicationUrl;
    card.dataset.apiOpportunity = 'true';

    card.dataset.rationale =
      matchExplanation ||
      `Required skills: ${
        Array.isArray(requiredSkills)
          ? requiredSkills.join(', ')
          : 'Not specified'
      }`;

    // Company
    const heading = document.createElement('h2');

    heading.className = 'text-sm font-bold';
    heading.textContent = company;

    // Role
    const role = document.createElement('p');

    role.className =
      'mt-1 text-sm font-semibold text-[#731F94]';

    role.textContent = title;

    // Location and category
    const meta = document.createElement('p');

    meta.className =
      'mt-2 text-[10px] leading-5 text-[#625B6D]';

    meta.textContent = [
      card.dataset.work,
      category,
      typeText,
      eligibilityText,
    ]
      .filter(Boolean)
      .join(' • ');

    // Match score
    const matchLabel = document.createElement('span');

    matchLabel.className =
      'mt-2 inline-flex rounded-full bg-[#EEE8FF] px-2 py-1 text-[10px] font-bold text-[#731F94]';

    matchLabel.textContent =
      matchScore === null
        ? 'Match not calculated'
        : `${matchScore}% match`;

    card.append(
      heading,
      role,
      meta,
      matchLabel
    );

    opportunityList?.append(card);
  });

  cards = [
    ...(opportunityList?.querySelectorAll(
      '.opportunity-card'
    ) || []),
  ];

  cards.forEach((card) => {
    card.addEventListener('click', () => {
      selectCard(card);
    });
  });

  closeMatchCount = cards.filter(
    (card) => card.dataset.relevant === 'true'
  ).length;

  computeBestView();
  updateMatchViewControls();

  selectedCard = cards[0] || null;

  if (selectedCard) {
    selectCard(selectedCard);
  }

  filterOpportunityCards();

  if (!cards.length && emptyState) {
    emptyState.textContent =
      'There are no active opportunities right now. Please check again later.';

    emptyState.classList.remove('hidden');
  }
};

// =====================================================
// 13. LOAD OPPORTUNITIES AND MATCHES
// =====================================================

// The API returns at most 50 listings per page, so read every page.
const OPPORTUNITY_PAGE_SIZE = 50;
const MAX_OPPORTUNITY_PAGES = 6;

const loadAllOpportunityPages = async () => {
  const all = [];
  const seen = new Set();

  for (let page = 1; page <= MAX_OPPORTUNITY_PAGES; page += 1) {
    let result;

    try {
      result = await window.SkillBridgeApi.get(
        `/api/v1/opportunities?page=${page}&limit=${OPPORTUNITY_PAGE_SIZE}`
      );
    } catch (error) {
      // The first page is required. Later pages are optional.
      if (page === 1) throw error;
      break;
    }

    const list = extractList(
      window.SkillBridgeApi.unwrap(result)
    );

    list.forEach((item) => {
      const id = String(
        getField(item, 'id', 'opportunityId', 'opportunity_id') || ''
      );

      if (id && seen.has(id)) return;
      if (id) seen.add(id);

      all.push(item);
    });

    if (list.length < OPPORTUNITY_PAGE_SIZE) break;
  }

  return all;
};

const loadApiOpportunities = async () => {
  if (status) {
    status.classList.remove('sr-only');
    status.textContent = 'Loading live opportunities…';
  }

  if (emptyState) {
    emptyState.textContent =
      'Loading live opportunities from your account…';

    emptyState.classList.remove('hidden');
  }

  try {
    if (!window.SkillBridgeApi.session()) {
      throw new Error(
        'Sign in to load opportunities for your account.'
      );
    }

    const [
      opportunityResult,
      matchResult,
    ] = await Promise.allSettled([
      loadAllOpportunityPages(),

      window.SkillBridgeApi.get(
        '/api/v1/matching'
      ),
    ]);

    // Opportunities are required for this page.
    if (opportunityResult.status === 'rejected') {
      throw opportunityResult.reason;
    }

    const opportunities = opportunityResult.value;

    // Matching is useful but should not prevent listings
    // from displaying if the matching endpoint fails.
    let matchList = [];

    if (matchResult.status === 'fulfilled') {
      const matchResponse =
        window.SkillBridgeApi.unwrap(
          matchResult.value
        );

      matchList = extractList(matchResponse);
    }

    // Build a map using the opportunity ID.
    matchScores = new Map();

    matchList.forEach((item) => {
      const opportunityId = getOpportunityId(item);

      if (opportunityId) {
        matchScores.set(
          opportunityId,
          item
        );
      }
    });

    // Order: close matches, other jobs that fit the goal, other jobs open
    // from Nigeria, then jobs that are not. Highest score first in each.
    const matchTier = (match) => {
      if (match?.isRelevant === true) return 0;
      if (match?.isOpenToNigeria === false) return 3;
      return match?.isGoalMatch === true ? 1 : 2;
    };

    opportunities.sort((a, b) => {
      const aId = String(
        getField(a, 'id', 'opportunityId', 'opportunity_id') || ''
      );

      const bId = String(
        getField(b, 'id', 'opportunityId', 'opportunity_id') || ''
      );

      const aMatch = matchScores.get(aId);
      const bMatch = matchScores.get(bId);

      const tierDifference = matchTier(aMatch) - matchTier(bMatch);

      if (tierDifference !== 0) return tierDifference;

      const aScore = getMatchScore(aMatch);
      const bScore = getMatchScore(bMatch);

      return (bScore ?? -1) - (aScore ?? -1);
    });

    renderApiOpportunities(opportunities);

    if (initialRoleBadge) {
      initialRoleBadge.textContent =
        `All Roles (${opportunities.length})`;
    }

    if (introBadge) {
      const closeMatches = matchList.filter(
        (match) => match.isRelevant === true
      ).length;

      introBadge.textContent = closeMatches
        ? `${closeMatches} close ${closeMatches === 1 ? 'match' : 'matches'}`
        : `${opportunities.length} listings`;

      introBadge.classList.remove('hidden');
    }

    if (status) {
      if (matchResult.status === 'rejected') {
        status.textContent =
          `${cards.length} opportunities loaded, but match scores could not be fetched.`;
      } else {
        status.textContent = closeMatchCount
          ? `${cards.length} listings loaded, ${closeMatchCount} close ${closeMatchCount === 1 ? 'match' : 'matches'}.`
          : `${cards.length} listings loaded.`;
      }

      // The label above the list already shows this; keep the
      // message for screen readers only.
      status.classList.add('sr-only');
    }
  } catch (error) {
    console.error(
      'Could not load SkillBridge opportunities:',
      error
    );

    const message =
      error?.message ||
      'An unexpected error occurred.';

    if (status) {
      status.classList.remove('sr-only');

      status.textContent =
        `Opportunities could not be loaded: ${message}`;
    }

    if (emptyState) {
      emptyState.textContent =
        `No opportunity data is available: ${message}`;

      emptyState.classList.remove('hidden');
    }
  }
};

// =====================================================
// 14. GENERATE / REFRESH MATCHES
// =====================================================

document
  .getElementById('employer-fast-track')
  ?.addEventListener('click', async () => {
    try {
      if (status) {
        status.classList.remove('sr-only');

        status.textContent =
          'Generating profile-based opportunity matches…';
      }

      await window.SkillBridgeApi.post(
        '/api/v1/matching/generate'
      );

      await loadApiOpportunities();

      showInfo(
        'Matches refreshed',
        'Your latest profile-based opportunity matches have been loaded.'
      );
    } catch (error) {
      console.error(
        'Could not generate opportunity matches:',
        error
      );

      showInfo(
        'Could not generate matches',
        error?.message ||
          'Something went wrong while generating matches.'
      );
    }
  });

// =====================================================
// 15. SHARE SELECTED OPPORTUNITY
// =====================================================

document
  .getElementById('detail-share')
  ?.addEventListener('click', async () => {
    if (!selectedCard) {
      showInfo(
        'No opportunity selected',
        'Select an opportunity before sharing it.'
      );

      return;
    }

    const slug = selectedRole()
      .toLowerCase()
      .trim()
      .replace(/\s+/g, '-');

    const url =
      `${window.location.origin}${window.location.pathname}#${encodeURIComponent(slug)}`;

    const shareStatus = document.getElementById(
      'share-status'
    );

    try {
      await navigator.clipboard.writeText(url);

      if (shareStatus) {
        shareStatus.textContent = 'Role link copied';
      }
    } catch {
      if (shareStatus) {
        shareStatus.textContent = url;
      }
    }
  });

// =====================================================
// 16. LOAD THE LIVE DATA
// =====================================================

loadApiOpportunities();

// =====================================================
// 16. SEARCH ON OTHER JOB PLATFORMS
// =====================================================

// Plain links to each platform's own search. No listings are copied.
// With no location on the profile the links search Nigeria, as before.
// With a location, every search uses it. Country is guessed from the
// place text (country or well-known city names) only to choose the right
// Indeed site and to leave out Jobberman where it has no site.
const COUNTRY_HINTS = [
  ['NG', ['nigeria', 'lagos', 'abuja', 'port harcourt', 'ibadan', 'kano', 'enugu', 'kaduna', 'benin city', 'warri', 'abeokuta', 'owerri', 'uyo', 'ilorin', 'akure', 'asaba', 'onitsha', 'maiduguri', 'ikeja', 'lekki']],
  ['CM', ['cameroon', 'cameroun', 'douala', 'yaounde', 'buea', 'bamenda', 'limbe', 'bafoussam', 'garoua', 'kumba', 'kribi']],
  ['GH', ['ghana', 'accra', 'kumasi', 'takoradi', 'tamale']],
  ['KE', ['kenya', 'nairobi', 'mombasa', 'kisumu', 'nakuru']],
  ['ZA', ['south africa', 'johannesburg', 'cape town', 'pretoria', 'durban']],
  ['OTHER', ['united kingdom', 'england', 'london', 'united states', 'usa', 'canada', 'germany', 'france', 'ireland', 'rwanda', 'uganda', 'tanzania', 'senegal', 'egypt']],
];

const detectCountry = (place) => {
  const text = ` ${String(place || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')} `;

  for (const [code, names] of COUNTRY_HINTS) {
    if (names.some((name) => text.includes(` ${name} `))) return code;
  }

  return '';
};

const INDEED_SITES = {
  NG: 'ng.indeed.com',
  GH: 'gh.indeed.com',
  KE: 'ke.indeed.com',
  ZA: 'za.indeed.com',
};

const PLATFORM_SEARCHES = [
  ['Jobberman', (role, place, country) => {
    if (country === 'GH') return `https://www.jobberman.com.gh/jobs?q=${role}`;
    // No Jobberman site for other countries, so no button.
    if (country && country !== 'NG') return '';
    return `https://www.jobberman.com/jobs?q=${role}`;
  }],
  ['LinkedIn', (role, place) =>
    `https://www.linkedin.com/jobs/search/?keywords=${role}&location=${place || 'Nigeria'}`],
  ['Indeed', (role, place, country) => {
    if (!place) return `https://ng.indeed.com/jobs?q=${role}`;
    const site = INDEED_SITES[country] || 'www.indeed.com';
    return `https://${site}/jobs?q=${role}&l=${place}`;
  }],
  ['Glassdoor', (role, place) => (place
    ? `https://www.glassdoor.com/Job/jobs.htm?sc.keyword=${role}&locKeyword=${place}`
    : `https://www.glassdoor.com/Job/jobs.htm?sc.keyword=${role}&locT=N&locId=177`)],
];

// Use the same goal as job matching: the latest completed analysis,
// then the target role saved on the profile.
const loadGoalTitle = async () => {
  try {
    const response = await window.SkillBridgeApi.get('/api/v1/skill-gaps');

    const latest = extractList(window.SkillBridgeApi.unwrap(response))
      .filter((gap) => gap.status === 'completed')
      .sort(
        (a, b) =>
          new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
      )[0];

    if (latest?.targetJobTitle?.trim()) {
      return latest.targetJobTitle.trim();
    }
  } catch (error) {
    console.error('Could not load the career goal:', error);
  }

  const saved = await window.SkillBridgeApi.getSurveyProfile();

  return saved.targetRole;
};

const showPlatformSearches = async () => {
  const container = document.getElementById('platform-search');
  const label = document.getElementById('platform-search-label');
  const links = document.getElementById('platform-search-links');

  if (!container || !label || !links || !window.SkillBridgeApi.session()) {
    return;
  }

  const goal = await loadGoalTitle();

  if (!goal) return;

  goalTitle = goal;
  updateMatchViewControls();

  // The location saved on the profile (survey answer as a fallback).
  let place = '';

  try {
    place = (await window.SkillBridgeApi.getSurveyProfile()).location || '';
  } catch (error) {
    console.error('Could not load the profile location:', error);
  }

  const country = detectCountry(place);

  label.textContent = place
    ? `Search for "${goal}" jobs in ${place} on:`
    : `Search for "${goal}" jobs on:`;

  links.replaceChildren(
    ...PLATFORM_SEARCHES.map(([name, buildUrl]) => [
      name,
      buildUrl(encodeURIComponent(goal), encodeURIComponent(place), country),
    ]).filter(([, href]) => href).map(([name, href]) => {
      const link = document.createElement('a');

      link.className =
        'shrink-0 rounded-full bg-[#F5F0FD] px-3 py-1.5 font-semibold text-[#731F94] hover:bg-[#EEE8FF]';
      link.href = href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = `Search on ${name}`;

      return link;
    })
  );

  container.classList.remove('hidden');
};

showPlatformSearches().catch((error) =>
  console.error('Could not show platform searches:', error)
);
