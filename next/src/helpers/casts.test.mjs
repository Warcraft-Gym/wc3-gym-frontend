import { test } from 'node:test';
import assert from 'node:assert/strict';
import { castLabel, channelInput, linkAdvice, linkOk, platformOf, onNow } from './casts.mjs';

test('the platform is the host of the channel URL', () => {
  assert.equal(platformOf('https://www.twitch.tv/grubby'), 'twitch');
  assert.equal(platformOf('twitch.tv/grubby'), 'twitch');
  assert.equal(platformOf('https://youtu.be/abc'), 'youtube');
  assert.equal(platformOf('https://m.youtube.com/watch?v=abc'), 'youtube');
  assert.equal(platformOf('https://kick.com/x'), null);
});

test('a claimed series is on now inside its window and with no result', () => {
  const at = Date.parse('2026-09-08T20:00:00Z');
  const series = { date_time: '2026-09-08T20:00:00Z', casts: [{ id: 1 }] };
  assert.equal(onNow(series, at - 29 * 60 * 1000), true);
  assert.equal(onNow(series, at + 4 * 60 * 60 * 1000), true);
  assert.equal(onNow(series, at - 31 * 60 * 1000), false);
  assert.equal(onNow(series, at + 5 * 60 * 60 * 1000), false);
  assert.equal(onNow({ ...series, casts: [] }, at), false);
  assert.equal(onNow({ ...series, date_time: null }, at), false);
  assert.equal(onNow({ ...series, player1_score: 2, player2_score: 0 }, at), false);
});

test('the field says what a viewer gets from the link that was typed', () => {
  assert.equal(linkAdvice('', false), 'Paste your Twitch channel, or the link of your YouTube stream.');
  assert.equal(linkAdvice('', true), 'Paste the video of your cast of this series.');
  assert.equal(linkAdvice('twitch.tv/grubby', false), 'Viewers open your Twitch channel. Add the video link as the VOD afterwards.');
  const youtubePage = 'A YouTube channel page does not open the stream. Paste the stream link.';
  assert.equal(linkAdvice('https://youtube.com/@grubby/live', false), youtubePage);
  assert.equal(linkAdvice('youtube.com/@you/live', false), youtubePage);
  assert.equal(linkAdvice('https://www.youtube.com/channel/UCabc', false), youtubePage);
  assert.equal(linkAdvice('https://www.youtube.com/watch?v=dQw4w9WgXcQ', false), 'Viewers open this video, and it stays the VOD after the stream.');
  assert.equal(linkAdvice('twitch.tv/videos/2233445566', false), 'Viewers open this Twitch video.');
  assert.equal(linkAdvice('twitch.tv/videos/2233445566', true), 'Viewers open this Twitch video.');
  assert.equal(linkAdvice('twitch.tv/grubby', true), 'Paste the video itself, not a Twitch channel.');
  assert.equal(linkAdvice('kick.com/grubby', true), 'Paste a twitch.tv or youtube.com link.');
  assert.equal(linkAdvice('twitch.tv', false), 'Paste the full link to your channel or stream.');
  assert.equal(linkAdvice('https://www.youtube.com/', false), 'Paste the full link to your channel or stream.');
});

test('a channel is a Twitch or YouTube link with a path', () => {
  for (const url of ['twitch.tv/you', 'https://www.twitch.tv/you/', 'https://www.youtube.com/@you/live', 'https://www.youtube.com/watch?v=abc', 'youtu.be/abc']) {
    assert.equal(linkOk(url, false), true, url);
  }
  // a phone keyboard capitalises the first letter, and the backend reads the host in any case
  assert.equal(linkOk('Twitch.tv/You', false), true);
  assert.equal(linkOk('HTTPS://WWW.YouTube.com/watch?v=aBc', true), true);
  assert.equal(platformOf('Twitch.tv/You'), 'twitch');
  for (const url of ['', 'example.com/me', 'twitch.tv', 'https://www.twitch.tv/']) {
    assert.equal(linkOk(url, false), false, url);
  }
});

test('a video is one Twitch or YouTube video, not a channel', () => {
  for (const url of ['twitch.tv/videos/123?t=1h2m', 'https://youtu.be/abc_-1', 'https://www.youtube.com/watch?v=abc', 'https://www.youtube.com/live/abc-1']) {
    assert.equal(linkOk(url, true), true, url);
  }
  for (const url of ['twitch.tv/you', 'https://www.youtube.com/@you/live', 'twitch.tv/videos/abc', 'youtube.com/watch', 'youtube.com/watch?list=abc']) {
    assert.equal(linkOk(url, true), false, url);
  }
});

test('a channel takes only the link shapes the backend takes', () => {
  const accepted = [
    'twitch.tv/gnlcaster',
    'https://m.twitch.tv/GNLcaster/',
    'youtube.com/@gnl',
    'https://www.youtube.com/@gnl/live',
    'https://www.youtube.com/channel/UCabc-123_x', 'https://www.youtube.com/@ウォークラフト',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42',
    'youtu.be/dQw4w9WgXcQ',
  ];
  for (const url of accepted) assert.equal(linkOk(url, false), true, url);
  const refused = ['twitch.tv/a/b', 'twitch.tv/videos', 'youtube.com/watch', 'youtube.com/watch?v=', 'youtube.com/feed/trending', 'twitch.tv/gnl caster'];
  for (const url of refused) assert.equal(linkOk(url, false), false, url);
  // a Twitch or YouTube link of no shape asks for the full link, and a video field still asks for the video
  assert.equal(linkAdvice('youtube.com/feed/trending', false), 'Paste the full link to your channel or stream.');
  assert.equal(linkAdvice('twitch.tv/a/b', false), 'Paste the full link to your channel or stream.');
  assert.equal(linkAdvice('youtube.com/watch?list=abc', true), 'Paste the video itself, not a YouTube channel.');
});

test("another member's cast reads without your", () => {
  assert.equal(linkAdvice('', false, false), 'Paste the Twitch channel, or the link of the YouTube stream.');
  assert.equal(linkAdvice('', true, false), 'Paste the video of this cast.');
  assert.equal(linkAdvice('twitch.tv/grubby', false, false), 'Viewers open this Twitch channel. Add the video link as the VOD afterwards.');
  assert.equal(linkAdvice('twitch.tv', false, false), 'Paste the full link to the channel or stream.');
  // a sentence with no your reads the same for both
  assert.equal(linkAdvice('twitch.tv/videos/2233445566', true, false), 'Viewers open this Twitch video.');
});

test('a profile channel takes a handle or a channel link and answers one URL', () => {
  assert.deepEqual(channelInput('twitch', 'grubby'), { url: 'https://twitch.tv/grubby' });
  assert.deepEqual(channelInput('twitch', ' https://www.twitch.tv/grubby/ '), { url: 'https://twitch.tv/grubby' });
  assert.deepEqual(channelInput('youtube', '@grubby'), { url: 'https://youtube.com/@grubby' });
  assert.deepEqual(channelInput('youtube', 'grubby'), { url: 'https://youtube.com/@grubby' });
  assert.deepEqual(channelInput('youtube', 'https://www.youtube.com/@grubby/live'), { url: 'https://youtube.com/@grubby' });
  assert.deepEqual(channelInput('youtube', 'https://youtube.com/channel/UCabc-123'), { url: 'https://youtube.com/channel/UCabc-123' });
  assert.deepEqual(channelInput('youtube', 'youtube.com/c/Grubby'), { url: 'https://youtube.com/c/Grubby' });
  assert.deepEqual(channelInput('youtube', 'youtube.com/user/Grubby'), { url: 'https://youtube.com/user/Grubby' });
  // A dot belongs to a YouTube handle, not a Twitch one, typed or pasted
  assert.deepEqual(channelInput('youtube', 'some.name'), { url: 'https://youtube.com/@some.name' });
  assert.equal(channelInput('twitch', 'some.name').url, null);
  assert.equal(channelInput('twitch', 'twitch.tv/some.name').url, null);
});

test('an empty profile channel clears the stored URL', () => {
  assert.deepEqual(channelInput('twitch', ''), { url: null });
  assert.deepEqual(channelInput('youtube', '  '), { url: null });
  assert.deepEqual(channelInput('twitch', null), { url: null });
});

test('a video link is refused in a profile channel field', () => {
  const video = 'That link opens one video. Paste your channel page instead.';
  assert.deepEqual(channelInput('twitch', 'twitch.tv/videos/2233445566'), { url: null, error: video });
  assert.deepEqual(channelInput('youtube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'), { url: null, error: video });
  assert.deepEqual(channelInput('youtube', 'https://youtu.be/dQw4w9WgXcQ'), { url: null, error: video });
  assert.deepEqual(channelInput('youtube', 'youtube.com/live/dQw4w9WgXcQ'), { url: null, error: video });
  assert.deepEqual(channelInput('twitch', 'https://youtube.com/watch?v=dQw4w9WgXcQ'), { url: null, error: video });
});

test('the wrong platform or a link that is no channel says what to paste', () => {
  assert.equal(channelInput('twitch', 'youtube.com/@grubby').error, 'Type your Twitch handle, or paste a twitch.tv channel link.');
  assert.equal(channelInput('youtube', 'twitch.tv/grubby').error, 'Type your YouTube @handle, or paste a youtube.com channel link.');
  assert.equal(channelInput('twitch', 'kick.com/grubby').url, null);
  assert.equal(channelInput('youtube', 'youtube.com/feed/subscriptions').url, null);
  // A link copied from a channel sub-page still names the channel
  assert.deepEqual(channelInput('twitch', 'twitch.tv/grubby/about'), { url: 'https://twitch.tv/grubby' });
});

test("a chip names the platform on its caster's own list, and the caster everywhere else", () => {
  const cast = { name: 'Caster', user_id: 7, channel_url: 'https://twitch.tv/caster' };
  assert.equal(castLabel(cast, 7), 'Twitch');
  assert.equal(castLabel({ ...cast, channel_url: 'https://youtube.com/live/abc' }, 7), 'YouTube');
  assert.equal(castLabel(cast), 'Caster');
  assert.equal(castLabel(cast, 8), 'Caster');
  // A link with no known platform keeps the name
  assert.equal(castLabel({ ...cast, channel_url: 'https://kick.com/caster' }, 7), 'Caster');
});
