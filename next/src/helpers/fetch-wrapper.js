import { backendUrl } from './backend-url';
import { saveReturnUrl } from './return-url.mjs';
import { clearSession } from './session-keys.mjs';
import { canSignInAgain } from './session-recovery.mjs';
import { useAuthStore } from '@/stores';

export const fetchWrapper = {
    get: request('GET'),
    post: request('POST'),
    put: request('PUT'),
    delete: request('DELETE'),
    fileUpload: request('FILE_UPLOAD'),
    postBinary: request('POST_BINARY'),  // POST request that receives binary data
    postPage: request('POST_PAGE'),  // POST that returns { items, total } from X-Total-Count
    getPage: request('GET_PAGE'),  // GET that returns { items, total } from X-Total-Count
    getAll: getAllPages('GET'),  // GET every row of a route, one limit/offset page at a time
    postAll: getAllPages('POST')  // POST every row of a route, one limit/offset page at a time
};

export const PAGE_LIMIT = 500;  // the largest limit the backend accepts

// Build the query string of a paged list request; keys without a value are left out
export function pageQuery({ limit, offset, search, sort, order } = {}) {
    const params = new URLSearchParams();
    const term = typeof search === 'string' ? search.trim() : search;

    for (const [key, value] of Object.entries({ limit, offset, search: term, sort, order })) {
        if (value !== undefined && value !== null && value !== '') {
            params.append(key, value);
        }
    }

    return params.toString();  // no leading '?'; the caller picks the separator
}

// Read pages until the collected rows reach the X-Total-Count of the route
function getAllPages(method) {
    const readPage = method === 'POST' ? 'postPage' : 'getPage';

    return async (url) => {
        const base = url.endsWith('?') || url.endsWith('&') ? url : `${url}${url.includes('?') ? '&' : '?'}`;
        const items = [];
        let total = 0;

        do {
            const pageUrl = `${base}limit=${PAGE_LIMIT}&offset=${items.length}`;
            const page = await fetchWrapper[readPage](pageUrl);
            const pageItems = page.items || [];
            total = page.total ?? items.length + pageItems.length;
            items.push(...pageItems);
            if (pageItems.length === 0) {
                break;  // stop when the route sends no more rows
            }
        } while (items.length < total);

        return items;
    };
}

function request(method) {
    // options reach fetch as they are, so a caller can ask for a fresh read with { cache: 'reload' }, which also refreshes the browser's copy
    return async (url, body, options) => {  // Mark as async
        let requestMethod = method;
        let fileUpload = false;
        let receiveBinary = false;

        if (requestMethod === "FILE_UPLOAD") {
            requestMethod = "POST";
            fileUpload = true;
        }
        if (requestMethod === "POST_BINARY") {
            requestMethod = "POST";
            receiveBinary = true;
        }
        let receivePage = false;
        if (requestMethod === "POST_PAGE") {
            requestMethod = "POST";
            receivePage = true;
        }
        if (requestMethod === "GET_PAGE") {
            requestMethod = "GET";
            receivePage = true;
        }

        // **Wait for headers to be resolved before passing them**
        const headers = await authHeader(requestMethod, url);
        const requestOptions = { ...options, method: requestMethod, headers };

        if (body) {
            if (fileUpload) {
                requestOptions.body = body;
            } else {
                requestOptions.headers['Content-Type'] = 'application/json';
                requestOptions.body = JSON.stringify(body);
            }
        }

        // **Await the fetch response**
        const response = await fetch(url, requestOptions);
        return handleResponse(response, receiveBinary, receivePage); // Awaiting inside handleResponse
    };
}

// no bearer on a non-admin GET: the edge caches these open reads by class (live, running, settled), never a request with one
// entrants keeps the bearer, so a member who signs up sees their own name at once
// bare series and series?match_id= keep the bearer: the match page and the season views re-read them right after a write
const EDGE_CACHED = /(\/events\/\d+\/ladder(\/players)?|\/events\/\d+\/series\?(player_id=\d+|is_fantasy_match=true)|\/events\/\d+\/achievements|\/events\/\d+\/stages\/\d+\/(series|standings)|\/home\/series(\/upcoming)?|\/koth\/(nights\/\d+\/)?board|\/leagues|\/maps(\?limit=\d+)?|\/config\/w3c|\/config\/settings\/\w+|\/users\/\d+\/ladder(\?season_id=\d+)?|\/users\/\d+\/ladder\/w3c-season(\?race=[A-Z]+)?|\/users\/\d+\/history|\/users\/\d+\/casts\?limit=\d+&offset=\d+|\/series\/\d+\/replays|\/(events|leagues)\/\d+\/teams(\/basic|\/\d+)?)$/;
// Career pages use query parameters for paging and sorting; a cache-busting query stays authenticated.
const CAREER_EDGE_CACHED = /\/stats\/career(?:\/\d+)?(?:\?(?:limit|offset|search|sort|order)=[^&]*(?:&(?:limit|offset|search|sort|order)=[^&]*)*)?$/;
// The events list takes archived, league_id, kind, limit and offset; a cache-busting `t` or an admin-only `published` filter stays authenticated.
// /me/events is the caller's own list and keeps its bearer, so a path ending in /me/events misses it.
const EVENTS_LIST_EDGE_CACHED = /(?<!\/me)\/events(?:\?(?:archived=(?:true|false)|league_id=\d+|kind=\w+|limit=\d+|offset=\d+)(?:&(?:archived=(?:true|false)|league_id=\d+|kind=\w+|limit=\d+|offset=\d+))*)?$/;

// exported so the raw FormData requests can send the same bearer
export async function authHeader(method, url) {
    if (!url.startsWith(backendUrl) || url.startsWith(`${backendUrl}/login`)) {
        return {};
    }

    const store = useAuthStore();
    // writes share these paths; an admin re-reads right after a write, so their reads skip the cache
    if (method === 'GET' && (EDGE_CACHED.test(url) || CAREER_EDGE_CACHED.test(url) || EVENTS_LIST_EDGE_CACHED.test(url)) && !store.isAdmin) return {};
    const token = await store.token();
    if (!token) return {};
    const headers = { Authorization: `Bearer ${token}` };
    if (store.viewAs) {  // the backend lowers an admin's role for this request
        headers['X-View-As'] = store.viewAs.role;
        if (store.viewAs.seats?.length) headers['X-View-Seats'] = store.viewAs.seats.map((seat) => `${seat.teamId}:${seat.seasonId}`).join(',');
    }
    return headers;
}

// Turn a failed response into an Error, keeping the body fields callers read for a code
function responseError(body, text, status) {
    const message = body?.message || body?.error || body?.msg || text.trim() || `HTTP ${status}`;
    return Object.assign(new Error(message), body, { message, status, body });
}

async function handleResponse(response, receiveBinary, receivePage = false) {
    if (!response.ok) {
        const store = useAuthStore();
        const { me, viewAs, logout } = store;

        // only a dead session (401) ends the session; a 403 is a permission refusal to show
        if (response.status === 401 && me && !viewAs) {
            if (canSignInAgain(store)) {
                // the dead session goes first: a token the backend refuses on the way back then has
                // no me to renew, so it shows the sign-in error instead of coming back here
                clearSession();
                saveReturnUrl(window.location.pathname + window.location.search);
                // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                window.location.href = `${backendUrl}/auth/discord/start`;
            } else {
                logout();
            }
        }

        // **Properly await the response before rejecting**
        const text = await response.text();
        let body = null;

        try {
            const parsed = text ? JSON.parse(text) : null;
            body = parsed && typeof parsed === 'object' ? parsed : null;
        } catch {
            body = null; // the raw text carries the message
        }

        return Promise.reject(responseError(body, text, response.status));
    }

    if (receiveBinary) {
        return response;
    }

    const text = await response.text();
    let data;
    try {
        data = text ? JSON.parse(text) : text;
    } catch {
        data = text;
    }

    if (receivePage) {
        const total = response.headers.get('X-Total-Count');
        return { items: data, total: total === null ? null : Number(total) };
    }
    return data;
}
