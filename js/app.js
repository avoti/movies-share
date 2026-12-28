let movies = [];
let currentDisplayedMovies = [];
let currentFilter = 'all';
let currentSort = 'rank';
let searchQuery = '';
let currentModalMovieId = null;
let lastFocusedEl = null;
let lastRandomMovieId = null;
let searchDebounceTimer = null;
let toastTimer = null;
let lastToggledId = null;
const selectedCategories = new Set();

const FALLBACK_POSTER = 'img/no-poster.svg';
const VIEW_STORAGE_KEY = 'movies_view_mode';
const UI_STATE_STORAGE_KEY = 'movies_ui_state_v1';
const WATCHED_STORAGE_KEY = 'movies_watched_v1';
const CUSTOM_STORAGE_KEY = 'movies_custom_v1';

const CATEGORY_ICONS = {
  'בראש הרשימה': 'img/categories/top.svg',
  'מצוינים וכדאי מאוד': 'img/categories/great.svg',
  'דוקו, אנימציה ואקשן/פנטזיה': 'img/categories/doco.svg',
  'קצב איטי, דרמטי או סוריאליסטי יותר': 'img/categories/drama.svg',
  'קולנוע אמנותי, כבד או נישתי': 'img/categories/art.svg',
  'אימה / מטריד': 'img/categories/horror.svg',
  'סרטים שכבר ראיתי': 'img/categories/watched.svg'
};

const SORT_LABELS = {
  rank: 'סדר הרשימה',
  'rating-desc': 'מיון לפי דירוג (גבוה לנמוך)',
  'year-desc': 'מיון לפי שנה (חדש לישן)',
  'year-asc': 'מיון לפי שנה (ישן לחדש)',
  'title-asc': "מיון לפי שם (א'-ב')"
};

const listEl = document.getElementById('movie-list');
const categoryBarEl = document.getElementById('category-filters');
const statsEl = document.getElementById('stats');
const progressFillEl = document.getElementById('progress-fill');
const statusEl = document.getElementById('status');
const statusTextEl = statusEl.querySelector('.status-text');
const searchEl = document.getElementById('search');
const searchClearBtn = document.getElementById('search-clear');
const sortSelectEl = document.getElementById('sort-select');
const segmentedControlEl = document.querySelector('.segmented-control');
const segmentedIndicatorEl = segmentedControlEl.querySelector('.segmented-indicator');
const resultsSummaryEl = document.getElementById('results-summary');
const resultsSummaryTextEl = document.getElementById('results-summary-text');
const resetFiltersBtn = document.getElementById('reset-filters-btn');
const randomBtn = document.getElementById('random-btn');
const viewToggleBtn = document.getElementById('view-toggle');
const backToTopBtn = document.getElementById('back-to-top');
const toastEl = document.getElementById('toast');
const toastMsgEl = document.getElementById('toast-msg');
const toastUndoBtn = document.getElementById('toast-undo');

// אלמנטים של חלונית התקציר
const modalEl = document.getElementById('movie-modal');
const modalCardEl = modalEl.querySelector('.modal-card');
const modalBgImgEl = document.getElementById('modal-bg-img');
const modalCloseBtn = document.getElementById('modal-close');
const modalPosterEl = document.getElementById('modal-poster');
const modalRankEl = document.getElementById('modal-rank');
const modalRatingEl = document.getElementById('modal-rating');
const modalTitleEl = document.getElementById('modal-title');
const modalMetaEl = document.getElementById('modal-meta');
const modalExtraMetaEl = document.getElementById('modal-extra-meta');
const modalOverviewLabelEl = document.getElementById('modal-overview-label');
const modalOverviewEl = document.getElementById('modal-overview');
const modalYoutubeLinkEl = document.getElementById('modal-youtube-link');
const modalImdbLinkEl = document.getElementById('modal-imdb-link');
const modalLetterboxdLinkEl = document.getElementById('modal-letterboxd-link');
const modalWatchBtn = document.getElementById('modal-watch-btn');
const modalRemoveBtn = document.getElementById('modal-remove-btn');
const modalNavEl = modalEl.querySelector('.modal-nav');
const modalPrevBtn = document.getElementById('modal-prev');
const modalNextBtn = document.getElementById('modal-next');
const modalCounterEl = document.getElementById('modal-counter');

// =========================================================================
// שמירה ושחזור מצב תצוגה וסינון
// =========================================================================
function saveUiState() {
  try {
    localStorage.setItem(UI_STATE_STORAGE_KEY, JSON.stringify({
      filter: currentFilter,
      sort: currentSort,
      categories: [...selectedCategories]
    }));
  } catch {}
}

function loadUiState() {
  try {
    const raw = localStorage.getItem(UI_STATE_STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (saved && (saved.filter === 'all' || saved.filter === 'unwatched' || saved.filter === 'watched')) {
      currentFilter = saved.filter;
    }
    if (saved && SORT_LABELS[saved.sort]) {
      currentSort = saved.sort;
    }
    if (saved && Array.isArray(saved.categories)) {
      saved.categories.forEach(c => {
        if (typeof c === 'string') selectedCategories.add(c);
      });
    }
  } catch {}
}

function syncFilterControlsUI() {
  segmentedControlEl.querySelectorAll('button').forEach(btn => {
    const isActive = btn.dataset.filter === currentFilter;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
  });
  sortSelectEl.value = currentSort;
  updateSegmentedIndicator();
}

// =========================================================================
// Segmented Control מחליק (חסין לבאגי RTL)
// =========================================================================
function updateSegmentedIndicator() {
  const activeBtn = segmentedControlEl.querySelector('button.active');
  if (!activeBtn) return;
  const containerRect = segmentedControlEl.getBoundingClientRect();
  const btnRect = activeBtn.getBoundingClientRect();
  if (btnRect.width === 0) return;
  const left = btnRect.left - containerRect.left - segmentedControlEl.clientLeft;
  segmentedIndicatorEl.style.width = `${btnRect.width}px`;
  segmentedIndicatorEl.style.transform = `translateX(${left}px)`;
  segmentedControlEl.classList.add('indicator-ready');
}

// =========================================================================
// דעיכת קצוות לסרגל הקטגוריות
// =========================================================================
function updateCategoryFade() {
  const first = categoryBarEl.firstElementChild;
  const last = categoryBarEl.lastElementChild;
  if (!first || !last) {
    categoryBarEl.classList.remove('fade-left', 'fade-right', 'fade-both');
    return;
  }
  const barRect = categoryBarEl.getBoundingClientRect();
  const firstRect = first.getBoundingClientRect();
  const lastRect = last.getBoundingClientRect();
  const minLeft = Math.min(firstRect.left, lastRect.left);
  const maxRight = Math.max(firstRect.right, lastRect.right);
  const overflowLeft = minLeft < barRect.left - 2;
  const overflowRight = maxRight > barRect.right + 2;

  categoryBarEl.classList.toggle('fade-both', overflowLeft && overflowRight);
  categoryBarEl.classList.toggle('fade-left', overflowLeft && !overflowRight);
  categoryBarEl.classList.toggle('fade-right', overflowRight && !overflowLeft);
}

categoryBarEl.addEventListener('scroll', updateCategoryFade, { passive: true });
window.addEventListener('resize', () => {
  updateSegmentedIndicator();
  updateCategoryFade();
}, { passive: true });

// =========================================================================
// כלי עזר וסטטוס
// =========================================================================
function setStatus(text, cls = '') {
  statusTextEl.textContent = text;
  statusEl.className = `status-pill ${cls}`;
}

function parseTitle(rawTitle) {
  const match = rawTitle.match(/\(([^)]+)\)/);
  if (!match) return { name: rawTitle, year: null, numericYear: null };
  const year = match[1].trim();
  const name = rawTitle.replace(match[0], '').replace(/\s{2,}/g, ' ').trim();
  const yearNumMatch = year.match(/\b(19|20)\d{2}\b/);
  const numericYear = yearNumMatch ? Number(yearNumMatch[0]) : null;
  return { name, year, numericYear };
}

function updateStats() {
  const watchedCount = movies.filter(m => m.watched).length;
  const total = movies.length;
  const pct = total ? Math.round((watchedCount / total) * 100) : 0;
  statsEl.textContent = `${watchedCount} מתוך ${total} נצפו (${pct}%)`;
  progressFillEl.style.width = `${pct}%`;
}

// =========================================================================
// Toast עם ביטול (Undo)
// =========================================================================
function hideToast() {
  toastEl.classList.remove('show');
  toastEl.setAttribute('aria-hidden', 'true');
  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }
}

function showToast(message, movieId) {
  lastToggledId = movieId;
  toastMsgEl.textContent = message;
  toastEl.classList.add('show');
  toastEl.setAttribute('aria-hidden', 'false');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 4500);
}

toastUndoBtn.addEventListener('click', () => {
  if (lastToggledId === null) return;
  const id = lastToggledId;
  lastToggledId = null;
  hideToast();
  toggleMovie(id, { fromUndo: true });
});

// =========================================================================
// Skeleton Loading
// =========================================================================
function renderSkeleton() {
  listEl.innerHTML = '';
  const section = document.createElement('section');
  section.className = 'category-section';
  const grid = document.createElement('div');
  grid.className = 'movies-grid';

  for (let i = 0; i < 8; i++) {
    const card = document.createElement('div');
    card.className = 'skeleton-card';
    card.innerHTML = `
      <div class="skeleton-poster skeleton-shimmer"></div>
      <div class="skeleton-info">
        <div class="skeleton-line skeleton-shimmer"></div>
        <div class="skeleton-line short skeleton-shimmer"></div>
      </div>
    `;
    grid.appendChild(card);
  }

  section.appendChild(grid);
  listEl.appendChild(section);
}

// =========================================================================
// סרגל קטגוריות עם מונים חיים
// =========================================================================
function getCategoryCount(category) {
  return movies.filter(m => {
    if (category !== null && m.category !== category) return false;
    if (currentFilter === 'watched' && !m.watched) return false;
    if (currentFilter === 'unwatched' && m.watched) return false;
    return true;
  }).length;
}

function renderCategoryBar() {
  const categories = [...new Set(movies.map(m => m.category))];
  categoryBarEl.innerHTML = '';

  const allBtn = document.createElement('button');
  allBtn.type = 'button';
  allBtn.dataset.category = '__all__';
  allBtn.className = `cat-pill ${selectedCategories.size === 0 ? 'active' : ''}`;

  const allLabel = document.createElement('span');
  allLabel.textContent = 'כל הקטגוריות';
  const allCount = document.createElement('span');
  allCount.className = 'cat-pill-count';
  allCount.textContent = String(getCategoryCount(null));
  allBtn.append(allLabel, allCount);

  allBtn.addEventListener('click', () => {
    selectedCategories.clear();
    saveUiState();
    renderCategoryBar();
    render();
  });
  categoryBarEl.appendChild(allBtn);

  categories.forEach(cat => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.category = cat;
    btn.className = `cat-pill ${selectedCategories.has(cat) ? 'active' : ''}`;

    const iconSrc = CATEGORY_ICONS[cat];
    if (iconSrc) {
      const img = document.createElement('img');
      img.className = 'cat-pill-icon';
      img.src = iconSrc;
      img.alt = '';
      btn.appendChild(img);
    }

    const span = document.createElement('span');
    span.textContent = cat;
    const countSpan = document.createElement('span');
    countSpan.className = 'cat-pill-count';
    countSpan.textContent = String(getCategoryCount(cat));

    btn.append(span, countSpan);

    btn.addEventListener('click', () => {
      if (selectedCategories.has(cat)) {
        selectedCategories.delete(cat);
      } else {
        selectedCategories.add(cat);
      }
      saveUiState();
      renderCategoryBar();
      render();
    });

    categoryBarEl.appendChild(btn);
  });

  requestAnimationFrame(updateCategoryFade);
}

function updateCategoryBarCounts() {
  categoryBarEl.querySelectorAll('.cat-pill').forEach(btn => {
    const countEl = btn.querySelector('.cat-pill-count');
    if (!countEl) return;
    const cat = btn.dataset.category;
    countEl.textContent = String(getCategoryCount(cat === '__all__' ? null : cat));
  });
}

// =========================================================================
// סינון ומיון מתקדם
// =========================================================================
function matchesSearch(movie, query) {
  if (!query) return true;
  if (movie.title.toLowerCase().includes(query)) return true;
  if (movie.overview && movie.overview.toLowerCase().includes(query)) return true;
  if (movie.category && movie.category.toLowerCase().includes(query)) return true;
  if (movie.director && movie.director.toLowerCase().includes(query)) return true;
  if (Array.isArray(movie.genres) && movie.genres.some(g => g.toLowerCase().includes(query))) return true;
  return false;
}

function getFilteredMovies() {
  return movies.filter(m => {
    if (currentFilter === 'watched' && !m.watched) return false;
    if (currentFilter === 'unwatched' && m.watched) return false;
    if (selectedCategories.size > 0 && !selectedCategories.has(m.category)) return false;
    if (searchQuery && !matchesSearch(m, searchQuery)) return false;
    return true;
  });
}

function getSortedMovies(list) {
  const copy = [...list];
  if (currentSort === 'rating-desc') {
    copy.sort((a, b) => ((b.rating ?? -1) - (a.rating ?? -1)) || (a.id - b.id));
  } else if (currentSort === 'year-desc') {
    copy.sort((a, b) => {
      const ay = a._parsed.numericYear;
      const by = b._parsed.numericYear;
      if (ay === null && by === null) return a.id - b.id;
      if (ay === null) return 1;
      if (by === null) return -1;
      return (by - ay) || (a.id - b.id);
    });
  } else if (currentSort === 'year-asc') {
    copy.sort((a, b) => {
      const ay = a._parsed.numericYear;
      const by = b._parsed.numericYear;
      if (ay === null && by === null) return a.id - b.id;
      if (ay === null) return 1;
      if (by === null) return -1;
      return (ay - by) || (a.id - b.id);
    });
  } else if (currentSort === 'title-asc') {
    copy.sort((a, b) => a._parsed.name.localeCompare(b._parsed.name, ['he', 'en'], { sensitivity: 'base' }));
  } else {
    copy.sort((a, b) => a.id - b.id);
  }
  return copy;
}

function hasActiveFilters() {
  return currentFilter !== 'all' || selectedCategories.size > 0 || searchQuery !== '' || currentSort !== 'rank';
}

function resetAllFilters() {
  currentFilter = 'all';
  currentSort = 'rank';
  searchQuery = '';
  searchEl.value = '';
  searchClearBtn.hidden = true;
  selectedCategories.clear();
  saveUiState();
  syncFilterControlsUI();
  renderCategoryBar();
  render();
}

resetFiltersBtn.addEventListener('click', resetAllFilters);

function updateResultsSummary(shownCount) {
  if (hasActiveFilters() && movies.length > 0) {
    resultsSummaryTextEl.textContent = `מציג ${shownCount} מתוך ${movies.length} סרטים`;
    resultsSummaryEl.hidden = false;
  } else {
    resultsSummaryEl.hidden = true;
  }
}

// =========================================================================
// מודאל קולנועי משודרג (ניווט, מקלדת, Swipe, מטא-דאטה וקישורים מהירים)
// =========================================================================
function updateModalWatchBtn(movie) {
  modalWatchBtn.className = `modal-watch-btn ${movie.watched ? 'watched' : ''}`;
  modalWatchBtn.textContent = movie.watched ? '✓ נצפה (לחץ לביטול)' : 'סמן כנצפה';
}

function updateModalNav(id) {
  const idx = currentDisplayedMovies.findIndex(m => m.id === id);
  if (idx === -1) {
    modalNavEl.hidden = true;
    return;
  }
  modalNavEl.hidden = false;
  modalPrevBtn.disabled = idx <= 0;
  modalNextBtn.disabled = idx >= currentDisplayedMovies.length - 1;
  modalCounterEl.textContent = `${idx + 1} / ${currentDisplayedMovies.length}`;
}

function openModal(id) {
  const movie = movies.find(m => m.id === id);
  if (!movie) return;

  if (currentModalMovieId === null) {
    lastFocusedEl = document.activeElement;
  }

  currentModalMovieId = id;
  const { name, year, numericYear } = movie._parsed || parseTitle(movie.title);
  const posterSrc = movie.poster || FALLBACK_POSTER;

  modalPosterEl.src = posterSrc;
  modalPosterEl.alt = movie.title;
  modalPosterEl.onerror = () => {
    modalPosterEl.onerror = null;
    modalPosterEl.src = FALLBACK_POSTER;
  };

  modalBgImgEl.src = posterSrc;
  modalBgImgEl.onerror = () => {
    modalBgImgEl.onerror = null;
    modalBgImgEl.src = FALLBACK_POSTER;
  };

  modalRankEl.textContent = rankLabel(movie);
  modalRemoveBtn.hidden = !movie.custom;

  if (movie.rating) {
    modalRatingEl.textContent = `★ ${movie.rating}`;
    modalRatingEl.style.display = '';
  } else {
    modalRatingEl.style.display = 'none';
  }

  modalTitleEl.textContent = name;

  modalMetaEl.innerHTML = '';
  if (year) {
    const yearPill = document.createElement('span');
    yearPill.className = 'meta-pill';
    yearPill.textContent = year;
    modalMetaEl.appendChild(yearPill);
  }
  const catPill = document.createElement('span');
  catPill.className = 'meta-pill';
  catPill.textContent = movie.category;
  modalMetaEl.appendChild(catPill);

  // מטא-דאטה מועשר (אורך, במאי, ז'אנרים)
  modalExtraMetaEl.innerHTML = '';
  let hasExtra = false;
  if (movie.runtime) {
    const rtPill = document.createElement('span');
    rtPill.className = 'meta-pill';
    rtPill.textContent = `⏱ ${movie.runtime} דק'`;
    modalExtraMetaEl.appendChild(rtPill);
    hasExtra = true;
  }
  if (movie.director) {
    const dirPill = document.createElement('span');
    dirPill.className = 'meta-pill';
    dirPill.textContent = `בימוי: ${movie.director}`;
    modalExtraMetaEl.appendChild(dirPill);
    hasExtra = true;
  }
  if (Array.isArray(movie.genres) && movie.genres.length > 0) {
    movie.genres.slice(0, 3).forEach(genre => {
      const gPill = document.createElement('span');
      gPill.className = 'meta-pill genre-pill';
      gPill.textContent = genre;
      modalExtraMetaEl.appendChild(gPill);
      hasExtra = true;
    });
  }
  modalExtraMetaEl.hidden = !hasExtra;

  // תקציר
  if (movie.overview && movie.overview.trim()) {
    const isHebrew = /[\u0590-\u05FF]/.test(movie.overview);
    modalOverviewLabelEl.textContent = isHebrew ? 'תקציר' : 'תקציר (אנגלית)';
    modalOverviewEl.textContent = movie.overview;
    modalOverviewEl.className = `modal-overview ${isHebrew ? '' : 'ltr'}`;
  } else {
    modalOverviewLabelEl.textContent = 'תקציר';
    modalOverviewEl.textContent = 'אין תקציר זמין עבור פריט זה.';
    modalOverviewEl.className = 'modal-overview empty';
  }

  // קישורים מהירים
  const queryText = name + (numericYear ? ` ${numericYear}` : '');
  modalYoutubeLinkEl.href = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${queryText} official trailer`)}`;
  modalImdbLinkEl.href = movie.imdb_id
    ? `https://www.imdb.com/title/${movie.imdb_id}/`
    : `https://www.imdb.com/find/?q=${encodeURIComponent(queryText)}`;
  modalLetterboxdLinkEl.href = `https://letterboxd.com/search/${encodeURIComponent(queryText)}/`;

  updateModalWatchBtn(movie);
  updateModalNav(id);

  modalEl.classList.add('open');
  modalEl.setAttribute('aria-hidden', 'false');
  document.body.classList.add('modal-open');
}

function closeModal() {
  currentModalMovieId = null;
  modalEl.classList.remove('open');
  modalEl.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('modal-open');
  if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
    lastFocusedEl.focus();
    lastFocusedEl = null;
  }
}

function navigateModal(step) {
  if (currentModalMovieId === null) return;
  const idx = currentDisplayedMovies.findIndex(m => m.id === currentModalMovieId);
  if (idx === -1) return;
  const nextIdx = idx + step;
  if (nextIdx >= 0 && nextIdx < currentDisplayedMovies.length) {
    openModal(currentDisplayedMovies[nextIdx].id);
  }
}

modalCloseBtn.addEventListener('click', closeModal);
modalPrevBtn.addEventListener('click', () => navigateModal(-1));
modalNextBtn.addEventListener('click', () => navigateModal(1));
modalEl.addEventListener('click', e => {
  if (e.target === modalEl) closeModal();
});
document.addEventListener('keydown', e => {
  if (currentModalMovieId === null) return;
  if (e.key === 'Escape') {
    closeModal();
  } else if (e.key === 'ArrowRight') {
    navigateModal(-1);
  } else if (e.key === 'ArrowLeft') {
    navigateModal(1);
  }
});
modalWatchBtn.addEventListener('click', () => {
  if (currentModalMovieId !== null) toggleMovie(currentModalMovieId);
});

// תמיכה ב-Swipe לדפדוף במובייל בתוך המודאל
let touchStartX = 0;
let touchStartY = 0;
modalCardEl.addEventListener('touchstart', e => {
  const t = e.changedTouches[0];
  touchStartX = t.clientX;
  touchStartY = t.clientY;
}, { passive: true });
modalCardEl.addEventListener('touchend', e => {
  if (currentModalMovieId === null) return;
  const t = e.changedTouches[0];
  const dx = t.clientX - touchStartX;
  const dy = t.clientY - touchStartY;
  if (Math.abs(dx) > 55 && Math.abs(dy) < 45) {
    if (dx > 0) navigateModal(1);
    else navigateModal(-1);
  }
}, { passive: true });

// =========================================================================
// "מה רואים הערב?" - בחירה אקראית חכמה
// =========================================================================
randomBtn.addEventListener('click', () => {
  if (movies.length === 0) return;

  let pool = currentDisplayedMovies.filter(m => !m.watched);
  if (pool.length === 0) pool = movies.filter(m => !m.watched);
  if (pool.length === 0) pool = currentDisplayedMovies.length ? currentDisplayedMovies : movies;

  let candidates = pool;
  if (pool.length > 1 && lastRandomMovieId !== null) {
    candidates = pool.filter(m => m.id !== lastRandomMovieId);
  }
  const picked = candidates[Math.floor(Math.random() * candidates.length)];
  lastRandomMovieId = picked.id;

  randomBtn.classList.remove('spinning');
  void randomBtn.offsetWidth;
  randomBtn.classList.add('spinning');

  setTimeout(() => {
    randomBtn.classList.remove('spinning');
    openModal(picked.id);
  }, 280);
});

// =========================================================================
// טעינה ושמירה (מקומית, בכל מכשיר בנפרד) ועדכון DOM נקודתי
// =========================================================================
// סרטים שהמשתמש הוסיף בעצמו, נשמרים רק במכשיר שלו
function loadCustomMovies() {
  try {
    const saved = JSON.parse(localStorage.getItem(CUSTOM_STORAGE_KEY));
    return Array.isArray(saved) ? saved.filter(m => m && m.id && typeof m.title === 'string') : [];
  } catch {
    return [];
  }
}

function saveCustomMovies() {
  const custom = movies.filter(m => m.custom).map(({ _parsed, watched, ...rest }) => rest);
  localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(custom));
}

function rankLabel(movie) {
  return movie.custom ? 'שלי' : `#${movie.id}`;
}

function sameTmdbItem(a, b) {
  return a.tmdb_id === b.tmdb_id && a.media_type === b.media_type;
}

function loadWatchedIds() {
  try {
    const saved = JSON.parse(localStorage.getItem(WATCHED_STORAGE_KEY));
    return new Set(Array.isArray(saved) ? saved : []);
  } catch {
    return new Set();
  }
}

function saveWatchedIds() {
  const ids = movies.filter(m => m.watched).map(m => m.id);
  localStorage.setItem(WATCHED_STORAGE_KEY, JSON.stringify(ids));
}

async function loadMovies() {
  renderSkeleton();
  setStatus('טוען...', 'saving');
  try {
    const res = await fetch('data/movies.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error('Load failed');
    const data = await res.json();
    const watchedIds = loadWatchedIds();
    const custom = loadCustomMovies().filter(c => {
      // סרט שנוסף בינתיים לרשימה הכללית: משאירים רק אותו ומעבירים אליו את הסימון
      const listed = data.find(m => sameTmdbItem(m, c));
      if (listed && watchedIds.has(c.id)) watchedIds.add(listed.id);
      return !listed;
    });
    movies = [...data, ...custom].map(m => ({ ...m, watched: watchedIds.has(m.id), _parsed: parseTitle(m.title) }));

    // הסרת קטגוריות שמורות שכבר לא קיימות בנתונים
    const validCategories = new Set(movies.map(m => m.category));
    [...selectedCategories].forEach(c => {
      if (!validCategories.has(c)) selectedCategories.delete(c);
    });

    setStatus('מוכן', 'saved');
    renderCategoryBar();
    render();
    requestAnimationFrame(() => {
      updateSegmentedIndicator();
      updateCategoryFade();
    });
  } catch {
    setStatus('שגיאה בטעינה', 'error');
    listEl.innerHTML = '';
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    const msg = document.createElement('div');
    msg.textContent = 'שגיאה בטעינת רשימת הסרטים.';
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'reset-filters-btn';
    retryBtn.textContent = 'נסה שוב';
    retryBtn.addEventListener('click', loadMovies);
    empty.append(msg, retryBtn);
    listEl.appendChild(empty);
  }
}

function renderEmptyState() {
  listEl.innerHTML = '';
  const empty = document.createElement('div');
  empty.className = 'empty-state';
  const msg = document.createElement('div');
  msg.textContent = 'לא נמצאו סרטים תואמים לסינון הנוכחי.';
  empty.appendChild(msg);

  if (hasActiveFilters()) {
    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'reset-filters-btn';
    clearBtn.textContent = 'נקה סינון';
    clearBtn.addEventListener('click', resetAllFilters);
    empty.appendChild(clearBtn);
  }

  listEl.appendChild(empty);
}

function applyTargetedCardUpdate(movie) {
  const card = listEl.querySelector(`.movie-card[data-id="${movie.id}"]`);

  if (currentFilter === 'all' && card) {
    card.classList.toggle('watched', movie.watched);
    const checkBtn = card.querySelector('.check-btn');
    if (checkBtn) {
      checkBtn.setAttribute('aria-label', movie.watched ? 'בטל סימון צפייה' : 'סמן כנצפה');
    }
    const meta = card.querySelector('.movie-meta');
    if (meta) {
      const existingPill = meta.querySelector('.watched-pill');
      if (movie.watched && !existingPill) {
        const watchedPill = document.createElement('span');
        watchedPill.className = 'meta-pill watched-pill';
        watchedPill.textContent = 'נצפה';
        meta.appendChild(watchedPill);
      } else if (!movie.watched && existingPill) {
        existingPill.remove();
      }
    }
    return;
  }

  if (card) {
    card.classList.add('removing');
    currentDisplayedMovies = currentDisplayedMovies.filter(m => m.id !== movie.id);
    updateResultsSummary(currentDisplayedMovies.length);
    if (currentModalMovieId !== null) updateModalNav(currentModalMovieId);

    const section = card.closest('.category-section');
    setTimeout(() => {
      card.remove();
      if (section) {
        const remaining = section.querySelectorAll('.movie-card:not(.removing)').length;
        const countEl = section.querySelector('.category-count');
        if (countEl) countEl.textContent = String(remaining);
        if (remaining === 0) section.remove();
      }
      if (listEl.querySelectorAll('.category-section').length === 0) {
        renderEmptyState();
      }
    }, 220);
    return;
  }

  // במקרה של Undo שמחזיר סרט לפילטר הפעיל
  render();
}

function toggleMovie(id, { fromUndo = false } = {}) {
  const movie = movies.find(m => m.id === id);
  if (!movie) return;

  movie.watched = !movie.watched;
  updateStats();
  updateCategoryBarCounts();
  applyTargetedCardUpdate(movie);

  if (currentModalMovieId === id) {
    updateModalWatchBtn(movie);
  }

  if (!fromUndo) {
    const { name } = movie._parsed || parseTitle(movie.title);
    showToast(movie.watched ? `"${name}" סומן כנצפה` : `"${name}" הוסר מנצפו`, id);
  }

  try {
    saveWatchedIds();
    setStatus('נשמר', 'saved');
  } catch {
    movie.watched = !movie.watched;
    updateStats();
    updateCategoryBarCounts();
    render();
    if (currentModalMovieId === id) updateModalWatchBtn(movie);
    hideToast();
    setStatus('שגיאה בשמירה', 'error');
  }
}

// =========================================================================
// יצירת כרטיס סרט ורינדור רשימה
// =========================================================================
function createMovieCard(movie) {
  const { name, year } = movie._parsed || parseTitle(movie.title);

  const card = document.createElement('div');
  card.className = `movie-card ${movie.watched ? 'watched' : ''}`;
  card.dataset.id = String(movie.id);
  card.tabIndex = 0;
  card.setAttribute('role', 'button');
  card.setAttribute('aria-label', movie.title);

  card.addEventListener('click', () => openModal(movie.id));
  card.addEventListener('keydown', e => {
    if (e.target.closest('.check-btn')) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openModal(movie.id);
    }
  });

  const posterWrap = document.createElement('div');
  posterWrap.className = 'poster-wrap';

  const poster = document.createElement('img');
  poster.className = 'movie-poster';
  poster.src = movie.poster || FALLBACK_POSTER;
  poster.alt = movie.title;
  poster.width = 62;
  poster.height = 92;
  poster.loading = 'lazy';
  poster.decoding = 'async';
  poster.onerror = () => {
    poster.onerror = null;
    poster.src = FALLBACK_POSTER;
  };

  const rank = document.createElement('span');
  rank.className = 'rank-badge';
  rank.textContent = rankLabel(movie);

  posterWrap.append(poster, rank);

  const info = document.createElement('div');
  info.className = 'movie-info';

  const title = document.createElement('div');
  title.className = 'movie-title';
  title.dir = 'auto';
  title.textContent = name;

  const meta = document.createElement('div');
  meta.className = 'movie-meta';

  if (year) {
    const yearPill = document.createElement('span');
    yearPill.className = 'meta-pill';
    yearPill.textContent = year;
    meta.appendChild(yearPill);
  }

  if (movie.rating) {
    const ratingPill = document.createElement('span');
    ratingPill.className = 'meta-pill rating-pill';
    ratingPill.textContent = `★ ${movie.rating}`;
    meta.appendChild(ratingPill);
  }

  if (movie.watched) {
    const watchedPill = document.createElement('span');
    watchedPill.className = 'meta-pill watched-pill';
    watchedPill.textContent = 'נצפה';
    meta.appendChild(watchedPill);
  }

  info.append(title, meta);

  const checkBtn = document.createElement('button');
  checkBtn.type = 'button';
  checkBtn.className = 'check-btn';
  checkBtn.setAttribute('aria-label', movie.watched ? 'בטל סימון צפייה' : 'סמן כנצפה');
  checkBtn.innerHTML = `
    <svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <polyline points="20 6 9 17 4 12"></polyline>
    </svg>
  `;
  checkBtn.addEventListener('click', e => {
    e.stopPropagation();
    toggleMovie(movie.id);
  });

  card.append(posterWrap, info, checkBtn);
  return card;
}

function render() {
  updateStats();

  const filtered = getFilteredMovies();
  const sorted = getSortedMovies(filtered);
  updateResultsSummary(sorted.length);

  listEl.innerHTML = '';

  if (sorted.length === 0) {
    currentDisplayedMovies = [];
    renderEmptyState();
    return;
  }

  if (currentSort !== 'rank') {
    currentDisplayedMovies = sorted;
    const section = document.createElement('section');
    section.className = 'category-section';

    const header = document.createElement('div');
    header.className = 'category-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'category-title-wrap';
    const h2 = document.createElement('h2');
    h2.className = 'category-title';
    h2.textContent = SORT_LABELS[currentSort] || 'תוצאות';
    titleWrap.appendChild(h2);

    const count = document.createElement('span');
    count.className = 'category-count';
    count.textContent = String(sorted.length);

    header.append(titleWrap, count);
    section.appendChild(header);

    const grid = document.createElement('div');
    grid.className = 'movies-grid';
    sorted.forEach(movie => grid.appendChild(createMovieCard(movie)));
    section.appendChild(grid);
    listEl.appendChild(section);
    return;
  }

  // תצוגה מקובצת לפי קטגוריה (סדר הרשימה)
  const groups = new Map();
  sorted.forEach(movie => {
    if (!groups.has(movie.category)) groups.set(movie.category, []);
    groups.get(movie.category).push(movie);
  });

  currentDisplayedMovies = [];
  groups.forEach((items, category) => {
    const section = document.createElement('section');
    section.className = 'category-section';

    const header = document.createElement('div');
    header.className = 'category-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'category-title-wrap';

    const iconSrc = CATEGORY_ICONS[category];
    if (iconSrc) {
      const icon = document.createElement('img');
      icon.className = 'category-header-icon';
      icon.src = iconSrc;
      icon.alt = '';
      titleWrap.appendChild(icon);
    }

    const h2 = document.createElement('h2');
    h2.className = 'category-title';
    h2.textContent = category;
    titleWrap.appendChild(h2);

    const count = document.createElement('span');
    count.className = 'category-count';
    count.textContent = String(items.length);

    header.append(titleWrap, count);
    section.appendChild(header);

    const grid = document.createElement('div');
    grid.className = 'movies-grid';
    items.forEach(movie => {
      currentDisplayedMovies.push(movie);
      grid.appendChild(createMovieCard(movie));
    });

    section.appendChild(grid);
    listEl.appendChild(section);
  });
}

// =========================================================================
// מאזיני חיפוש, סינון ומיון
// =========================================================================
searchEl.addEventListener('input', e => {
  const raw = e.target.value;
  searchClearBtn.hidden = raw.length === 0;
  if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
  searchDebounceTimer = setTimeout(() => {
    searchQuery = raw.trim().toLowerCase();
    render();
  }, 130);
});

searchClearBtn.addEventListener('click', () => {
  if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
  searchEl.value = '';
  searchClearBtn.hidden = true;
  searchQuery = '';
  render();
  searchEl.focus();
});

segmentedControlEl.querySelectorAll('button').forEach(btn => {
  btn.addEventListener('click', () => {
    currentFilter = btn.dataset.filter;
    saveUiState();
    syncFilterControlsUI();
    updateCategoryBarCounts();
    render();
  });
});

sortSelectEl.addEventListener('change', e => {
  currentSort = e.target.value;
  saveUiState();
  render();
});

// =========================================================================
// מנגנון הסתרה חכמה של התפריט בגלילה + כפתור חזרה למעלה
// =========================================================================
let lastScrollTop = 0;
const headerEl = document.querySelector('.glass-header');
const SCROLL_THRESHOLD = 18;

window.addEventListener('scroll', () => {
  const scrollTop = window.scrollY || document.documentElement.scrollTop;

  backToTopBtn.classList.toggle('visible', scrollTop > 500);

  if (scrollTop <= 0) {
    headerEl.classList.remove('hidden');
    lastScrollTop = 0;
    return;
  }

  const delta = scrollTop - lastScrollTop;

  if (scrollTop < 30) {
    headerEl.classList.remove('hidden');
  } else if (Math.abs(delta) > SCROLL_THRESHOLD) {
    if (delta > 0) {
      headerEl.classList.add('hidden');
    } else {
      headerEl.classList.remove('hidden');
    }
    lastScrollTop = scrollTop;
  }
}, { passive: true });

backToTopBtn.addEventListener('click', () => {
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

// =========================================================================
// החלפת תצוגה בין רשימה לאריחים (נשמר מקומית לכל מכשיר)
// =========================================================================
const ICON_GRID = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <rect x="3" y="3" width="7" height="7" rx="1.5"></rect>
    <rect x="14" y="3" width="7" height="7" rx="1.5"></rect>
    <rect x="3" y="14" width="7" height="7" rx="1.5"></rect>
    <rect x="14" y="14" width="7" height="7" rx="1.5"></rect>
  </svg>
`;

const ICON_LIST = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <line x1="8" y1="6" x2="21" y2="6"></line>
    <line x1="8" y1="12" x2="21" y2="12"></line>
    <line x1="8" y1="18" x2="21" y2="18"></line>
    <circle cx="4" cy="6" r="1" fill="currentColor"></circle>
    <circle cx="4" cy="12" r="1" fill="currentColor"></circle>
    <circle cx="4" cy="18" r="1" fill="currentColor"></circle>
  </svg>
`;

let viewMode = 'list';
try {
  const saved = localStorage.getItem(VIEW_STORAGE_KEY);
  if (saved === 'grid' || saved === 'list') viewMode = saved;
} catch {}

function applyViewMode(mode) {
  viewMode = mode;
  const isGrid = mode === 'grid';
  listEl.classList.toggle('view-grid', isGrid);
  viewToggleBtn.innerHTML = isGrid ? ICON_LIST : ICON_GRID;
  viewToggleBtn.title = isGrid ? 'עבור לתצוגת רשימה' : 'עבור לתצוגת אריחים';
  viewToggleBtn.setAttribute('aria-label', viewToggleBtn.title);
  try {
    localStorage.setItem(VIEW_STORAGE_KEY, mode);
  } catch {}
}

viewToggleBtn.addEventListener('click', () => {
  applyViewMode(viewMode === 'grid' ? 'list' : 'grid');
});

// אתחול
loadUiState();
applyViewMode(viewMode);
syncFilterControlsUI();
loadMovies();
