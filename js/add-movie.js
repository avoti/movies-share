// =========================================================================
// הוספת סרט אישית דרך TMDB. הטוקן והסרטים שנוספו נשמרים רק במכשיר הזה.
// נטען אחרי app.js ומשתמש במשתנים ובפונקציות שלו.
// =========================================================================
const TOKEN_STORAGE_KEY = 'movies_tmdb_token_v1';
const TMDB_API = 'https://api.themoviedb.org/3';
const TMDB_IMG = 'https://image.tmdb.org/t/p';

const addBtn = document.getElementById('add-btn');
const addModalEl = document.getElementById('add-modal');
const addCloseBtn = document.getElementById('add-close');
const tokenFormEl = document.getElementById('token-form');
const tokenInputEl = document.getElementById('token-input');
const tokenSaveBtn = document.getElementById('token-save');
const tokenRemoveBtn = document.getElementById('token-remove');
const tmdbFormEl = document.getElementById('tmdb-form');
const tmdbQueryEl = document.getElementById('tmdb-query');
const addCategoryEl = document.getElementById('add-category');
const addMessageEl = document.getElementById('add-message');
const tmdbResultsEl = document.getElementById('tmdb-results');

let searchSeq = 0;

function getToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function setAddMessage(text, isError = false) {
  addMessageEl.textContent = text;
  addMessageEl.classList.toggle('error', isError);
}

async function tmdbGet(path, params = {}, token = getToken()) {
  const res = await fetch(`${TMDB_API}${path}?${new URLSearchParams(params)}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }
  });
  if (!res.ok) {
    const err = new Error(`TMDB ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

function describeTmdbError(err) {
  if (err.status === 401) return 'TMDB דחה את הטוקן. בדקו שהעתקתם את הטוקן הארוך (API Read Access Token) במלואו.';
  if (err.status === 429) return 'יותר מדי בקשות ל-TMDB. נסו שוב בעוד רגע.';
  if (err.status) return 'TMDB לא זמין כרגע. נסו שוב מאוחר יותר.';
  return 'אין חיבור ל-TMDB. בדקו את האינטרנט ונסו שוב.';
}

// ===== פתיחה וסגירה =====
function refreshAddModal() {
  const hasToken = getToken() !== '';
  tokenFormEl.hidden = hasToken;
  tmdbFormEl.hidden = !hasToken;
  tokenRemoveBtn.hidden = !hasToken;
  tmdbResultsEl.replaceChildren();
  setAddMessage('');
  (hasToken ? tmdbQueryEl : tokenInputEl).focus();
}

function openAddModal() {
  if (movies.length === 0) return; // הרשימה עוד לא נטענה
  const previous = addCategoryEl.value;
  const categories = [...new Set(movies.map(m => m.category))];
  addCategoryEl.replaceChildren(...categories.map(c => new Option(c, c)));
  if (categories.includes(previous)) addCategoryEl.value = previous;

  addModalEl.inert = false;
  addModalEl.classList.add('open');
  document.body.classList.add('modal-open');
  refreshAddModal();
}

function closeAddModal() {
  searchSeq++;
  tokenInputEl.value = '';
  addModalEl.classList.remove('open');
  addModalEl.inert = true;
  document.body.classList.remove('modal-open');
  addBtn.focus();
}

addBtn.addEventListener('click', openAddModal);
addCloseBtn.addEventListener('click', closeAddModal);
addModalEl.addEventListener('click', e => {
  if (e.target === addModalEl) closeAddModal();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && addModalEl.classList.contains('open')) closeAddModal();
});

// ===== טוקן =====
tokenFormEl.addEventListener('submit', async e => {
  e.preventDefault();
  const token = tokenInputEl.value.trim().replace(/^Bearer\s+/i, '');
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) {
    setAddMessage('זה לא נראה כמו הטוקן הנכון. צריך את הארוך, API Read Access Token, ולא את ה-API Key הקצר.', true);
    return;
  }
  tokenSaveBtn.disabled = true;
  setAddMessage('בודק את הטוקן...');
  try {
    await tmdbGet('/configuration', {}, token);
  } catch (err) {
    setAddMessage(describeTmdbError(err), true);
    return;
  } finally {
    tokenSaveBtn.disabled = false;
  }
  try {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    setAddMessage('לא הצלחתי לשמור את הטוקן במכשיר.', true);
    return;
  }
  tokenInputEl.value = '';
  refreshAddModal();
});

tokenRemoveBtn.addEventListener('click', () => {
  searchSeq++;
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {}
  refreshAddModal();
});

// ===== חיפוש =====
tmdbFormEl.addEventListener('submit', async e => {
  e.preventDefault();
  const query = tmdbQueryEl.value.trim();
  if (!query) return;
  const seq = ++searchSeq;
  tmdbResultsEl.replaceChildren();
  setAddMessage('מחפש...');
  try {
    const data = await tmdbGet('/search/multi', { query, language: 'he-IL', include_adult: 'false' });
    if (seq !== searchSeq) return;
    const items = data.results.filter(r => r.media_type === 'movie' || r.media_type === 'tv');
    setAddMessage(items.length ? '' : 'לא נמצאו תוצאות. נסו את השם באנגלית.');
    tmdbResultsEl.replaceChildren(...items.map(createResultRow));
  } catch (err) {
    if (seq === searchSeq) setAddMessage(describeTmdbError(err), true);
  }
});

function createResultRow(item) {
  const row = document.createElement('div');
  row.className = 'tmdb-result';

  const img = document.createElement('img');
  img.src = item.poster_path ? `${TMDB_IMG}/w92${item.poster_path}` : FALLBACK_POSTER;
  img.alt = '';

  const info = document.createElement('div');
  info.className = 'tmdb-result-info';
  const name = document.createElement('bdi');
  name.textContent = item.title || item.name;
  const sub = document.createElement('small');
  const year = (item.release_date || item.first_air_date || '').slice(0, 4);
  sub.textContent = [item.media_type === 'tv' ? 'סדרה' : 'סרט', year].filter(Boolean).join(' · ');
  info.append(name, sub);

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'add-action-btn';
  const exists = movies.some(m => sameTmdbItem(m, { tmdb_id: item.id, media_type: item.media_type }));
  btn.textContent = exists ? 'ברשימה' : 'הוסף';
  btn.disabled = exists;
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    btn.textContent = 'מוסיף...';
    setAddMessage('');
    try {
      addCustomMovie(await buildMovie(item.id, item.media_type, addCategoryEl.value));
      btn.textContent = 'נוסף ✓';
    } catch (err) {
      btn.disabled = false;
      btn.textContent = 'הוסף';
      setAddMessage(err.saveFailed ? 'לא הצלחתי לשמור את הסרט במכשיר.' : describeTmdbError(err), true);
    }
  });

  row.append(img, info, btn);
  return row;
}

// ===== בניית הרשומה, באותו מבנה כמו movies.json =====
async function buildMovie(tmdbId, mediaType, category) {
  const [he, en] = await Promise.all([
    tmdbGet(`/${mediaType}/${tmdbId}`, { language: 'he-IL', append_to_response: 'credits,external_ids' }),
    tmdbGet(`/${mediaType}/${tmdbId}`, { language: 'en-US' })
  ]);

  // הסוגריים בשם שמורים לשנה (parseTitle)
  const name = (en.title || en.name || he.title || he.name).replace(/[()]/g, '').trim();
  const year = (en.release_date || en.first_air_date || '').slice(0, 4);
  const director = mediaType === 'movie'
    ? he.credits?.crew?.find(c => c.job === 'Director')?.name
    : he.created_by?.[0]?.name;
  const posterPath = he.poster_path || en.poster_path;

  return {
    // מזהה קבוע לפי TMDB, גבוה מהמספרים של הרשימה הכללית
    id: (mediaType === 'tv' ? 2e9 : 1e9) + tmdbId,
    custom: true,
    title: year ? `${name} (${year})` : name,
    category,
    poster: posterPath ? `${TMDB_IMG}/w342${posterPath}` : '',
    overview: (he.overview || en.overview || '').trim(),
    rating: he.vote_average ? Math.round(he.vote_average * 10) / 10 : null,
    tmdb_id: tmdbId,
    media_type: mediaType,
    runtime: he.runtime || he.episode_run_time?.[0] || he.last_episode_to_air?.runtime || null,
    director: director || null,
    genres: (he.genres || []).slice(0, 3).map(g => g.name).filter(Boolean),
    imdb_id: he.external_ids?.imdb_id || null
  };
}

function commitMovies(next) {
  const previous = movies;
  movies = next;
  try {
    saveCustomMovies();
  } catch {
    movies = previous;
    const err = new Error('save failed');
    err.saveFailed = true;
    throw err;
  }
  renderCategoryBar();
  render();
}

function addCustomMovie(movie) {
  if (movies.some(m => m.id === movie.id)) return;
  commitMovies([...movies, { ...movie, watched: false, _parsed: parseTitle(movie.title) }]);
}

modalRemoveBtn.addEventListener('click', () => {
  const movie = movies.find(m => m.id === currentModalMovieId);
  if (!movie?.custom || !confirm(`להסיר את "${movie._parsed.name}" מהרשימה שלך?`)) return;
  try {
    commitMovies(movies.filter(m => m !== movie));
    hideToast();
    closeModal();
    saveWatchedIds();
  } catch {
    setStatus('שגיאה בשמירה', 'error');
  }
});
