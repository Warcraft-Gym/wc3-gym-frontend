import { isUnscored } from './season-phase.mjs';

// The host in lower case without www or m, the path without its query or a trailing slash, and the query
const hostPath = (url) => {
  const text = (url || '').trim().replace(/^https?:\/\//i, '').split('#')[0];
  const clean = text.split('?')[0];
  const cut = clean.indexOf('/');
  const host = (cut < 0 ? clean : clean.slice(0, cut)).toLowerCase().replace(/^(www|m)\./, '');
  return [host, cut < 0 ? '' : clean.slice(cut).replace(/\/$/, ''), new URLSearchParams(text.slice(clean.length))];
};

// The platform of a cast, read off its channel URL; nothing is stored
export const platformOf = (url) => {
  const [host] = hostPath(url);
  if (host === 'twitch.tv') return 'twitch';
  if (host === 'youtube.com' || host === 'youtu.be') return 'youtube';
  return null;
};

export const PLATFORM_ICONS = { twitch: 'mdi-twitch', youtube: 'mdi-youtube' };
export const PLATFORM_NAMES = { twitch: 'Twitch', youtube: 'YouTube' };

// A chip names its caster, or the platform on the caster's own list, which names them already; an unknown platform keeps the name
/** @param {{ name: string, user_id: number, channel_url?: string | null }} cast @param {number} [ofCaster] @returns {string} */
export const castLabel = (cast, ofCaster) =>
  (cast.user_id === ofCaster && PLATFORM_NAMES[platformOf(cast.channel_url)]) || cast.name;

// One video rather than a channel, by the rule the backend holds a VOD to
const VIDEO_PATHS = { 'twitch.tv': /^\/videos\/\d+$/, 'youtube.com': /^(\/watch|\/live\/[\w-]+)$/, 'youtu.be': /^\/[\w-]+$/ };
// A youtube.com /watch link is a video only with a v
const isVideo = ([host, path, query]) =>
  (VIDEO_PATHS[host]?.test(path) ?? false) && (host !== 'youtube.com' || path !== '/watch' || Boolean(query.get('v')));
// The channel pages the backend takes besides a video
const CHANNEL_PATHS = { 'twitch.tv': /^\/(?!videos$)\w+$/, 'youtube.com': /^\/(@[^/]+(\/live)?|(channel|c|user)\/[^/]+)$/ };

// Whether the backend takes the link: a video, or for a channel also a channel page; no whitespace inside
export const linkOk = (url, wantVideo) => {
  if (/\s/.test((url || '').trim())) return false;
  const [host, path, query] = hostPath(url);
  return isVideo([host, path, query]) || (!wantVideo && (CHANNEL_PATHS[host]?.test(path) ?? false));
};

// What a viewer gets from this link, as a sentence, so the field answers back while you type; `own` is false for another member's cast
export const linkAdvice = (url, wantVideo, own = true) => {
  const text = (url || '').trim();
  if (!text) {
    if (wantVideo) return own ? 'Paste the video of your cast of this series.' : 'Paste the video of this cast.';
    return own ? 'Paste your Twitch channel, or the link of your YouTube stream.' : 'Paste the Twitch channel, or the link of the YouTube stream.';
  }
  const platform = platformOf(text);
  if (!platform) return 'Paste a twitch.tv or youtube.com link.';
  const video = linkOk(text, true);
  if (wantVideo) {
    return video
      ? `Viewers open this ${PLATFORM_NAMES[platform]} video.`
      : `Paste the video itself, not a ${PLATFORM_NAMES[platform]} channel.`;
  }
  if (!linkOk(text, false)) return own ? 'Paste the full link to your channel or stream.' : 'Paste the full link to the channel or stream.';
  if (video && platform === 'youtube') return 'Viewers open this video, and it stays the VOD after the stream.';
  if (video) return 'Viewers open this Twitch video.';
  if (platform === 'youtube') return 'A YouTube channel page does not open the stream. Paste the stream link.';
  return own
    ? 'Viewers open your Twitch channel. Add the video link as the VOD afterwards.'
    : 'Viewers open this Twitch channel. Add the video link as the VOD afterwards.';
};

// A profile channel, typed as a handle or pasted as a link, normalised to what gets stored.
// A video link is refused here: a profile holds the channel, a cast holds the video
const CHANNEL_ERROR = {
  twitch: 'Type your Twitch handle, or paste a twitch.tv channel link.',
  youtube: 'Type your YouTube @handle, or paste a youtube.com channel link.',
};
const YOUTUBE_CHANNEL_PATH = /^\/(channel|c|user)\/[\w.-]+/;
// A Twitch handle holds letters, digits and underscores; a YouTube handle also takes a dot or a dash
const HANDLE = { twitch: /^\w+$/, youtube: /^[\w.-]+$/ };

export const channelInput = (platform, text) => {
  const raw = (text || '').trim();
  if (!raw) return { url: null };
  const wrong = { url: null, error: CHANNEL_ERROR[platform] };
  const typed = platformOf(raw);
  if (!typed) {  // a bare handle, with or without the @ YouTube writes
    const handle = raw.replace(/^@/, '');
    if (raw.includes('/') || !HANDLE[platform]?.test(handle)) return wrong;
    return { url: platform === 'twitch' ? `https://twitch.tv/${handle}` : `https://youtube.com/@${handle}` };
  }
  const [host, path] = hostPath(raw);
  if (VIDEO_PATHS[host]?.test(path)) return { url: null, error: 'That link opens one video. Paste your channel page instead.' };
  if (typed !== platform) return wrong;
  if (platform === 'twitch') {
    // The first path segment is the channel, so a sub-page link works the way the YouTube branch does
    const handle = path.match(/^\/(\w+)(?:\/|$)/);
    return handle ? { url: `https://twitch.tv/${handle[1]}` } : wrong;
  }
  const at = path.match(/^\/@([\w.-]+)/);
  if (at) return { url: `https://youtube.com/@${at[1]}` };
  const channel = path.match(YOUTUBE_CHANNEL_PATH);
  return channel ? { url: `https://youtube.com${channel[0]}` } : wrong;
};

// A cast series counts as on now from half an hour before its time to four hours after
const BEFORE = 30 * 60 * 1000;
const AFTER = 4 * 60 * 60 * 1000;

// A claimed series with no result, inside its window. No platform is asked
export const onNow = (series, now = Date.now()) => {
  if (!series?.casts?.length || !series.date_time) return false;
  if (!isUnscored(series)) return false;
  const at = Date.parse(series.date_time);
  return at - BEFORE <= now && now <= at + AFTER;
};
