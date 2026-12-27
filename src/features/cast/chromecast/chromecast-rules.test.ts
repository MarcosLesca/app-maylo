import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  CHROMECAST_PROXY_MESSAGE,
  chromecastBlocker,
  chromecastContentType,
  chromecastPlayback,
  isVideoDevice,
} from './chromecast-rules.ts';

const candidate = (url: string, cookie = '') => ({ url, cookie });

test('the proxy message is the plain Spanish sentence the sheet shows', () => {
  assert.equal(
    CHROMECAST_PROXY_MESSAGE,
    'Este video necesita pasar por el teléfono y eso todavía no anda con Chromecast. Probá con otra tele o con otro video.',
  );
});

test('a plain MP4 or HLS link without cookies can go straight to the Chromecast', () => {
  assert.equal(chromecastBlocker(candidate('https://cdn.example.com/movie.mp4')), null);
  assert.equal(chromecastBlocker(candidate('https://cdn.example.com/live/index.m3u8?token=1')), null);
});

test('YouTube pages, short links and their video streams are blocked with the proxy message', () => {
  for (const url of [
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://m.youtube.com/shorts/dQw4w9WgXcQ',
    'https://youtube.com/watch?v=dQw4w9WgXcQ',
    'https://youtu.be/dQw4w9WgXcQ',
    'https://rr3---sn-abc.googlevideo.com/videoplayback?expire=1',
    'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
  ]) {
    assert.equal(chromecastBlocker(candidate(url)), CHROMECAST_PROXY_MESSAGE, url);
  }
});

test('a host that only looks like YouTube is not blocked', () => {
  assert.equal(chromecastBlocker(candidate('https://notyoutube.com/video.mp4')), null);
  assert.equal(chromecastBlocker(candidate('https://youtube.com.example.org/video.mp4')), null);
});

test('a candidate that carries a cookie is blocked with the proxy message', () => {
  assert.equal(
    chromecastBlocker(candidate('https://cdn.example.com/movie.mp4', 'session=abc')),
    CHROMECAST_PROXY_MESSAGE,
  );
});

test('an empty cookie does not block', () => {
  assert.equal(chromecastBlocker(candidate('https://cdn.example.com/movie.mp4', '')), null);
});

test('an unparseable URL is not reported as YouTube', () => {
  assert.equal(chromecastBlocker(candidate('not a url')), null);
});

test('content type: HLS playlists are application/x-mpegURL, also with a query or upper case', () => {
  assert.equal(chromecastContentType('https://a.example/x/index.m3u8'), 'application/x-mpegURL');
  assert.equal(chromecastContentType('https://a.example/x/INDEX.M3U8?sig=1#t'), 'application/x-mpegURL');
});

test('content type: MP4 files are video/mp4', () => {
  assert.equal(chromecastContentType('https://a.example/movie.mp4'), 'video/mp4');
  assert.equal(chromecastContentType('https://a.example/movie.m4v?x=1'), 'video/mp4');
});

test('content type: WebM and DASH get their own type', () => {
  assert.equal(chromecastContentType('https://a.example/clip.webm'), 'video/webm');
  assert.equal(chromecastContentType('https://a.example/manifest.mpd'), 'application/dash+xml');
});

test('content type: a playlist named only in the query is still HLS', () => {
  assert.equal(chromecastContentType('https://a.example/play?src=https%3A%2F%2Fb.example%2Fmaster.m3u8'), 'application/x-mpegURL');
});

test('content type: an unknown path is guessed as MP4', () => {
  assert.equal(chromecastContentType('https://a.example/stream/12345'), 'video/mp4');
});

const status = (fields: Record<string, unknown>) => ({
  streamPosition: 10,
  playbackRate: 1,
  volume: 0.5,
  isMuted: false,
  mediaInfo: { streamDuration: 100 },
  ...fields,
});

test('no media status: nothing is known and nothing ended', () => {
  assert.deepEqual(chromecastPlayback(null, 0), { position: null, duration: null, ended: false });
});

test('playing: the position advances with the time since the status arrived', () => {
  assert.deepEqual(chromecastPlayback(status({ playerState: 'playing' }), 2500), {
    position: 12.5,
    duration: 100,
    paused: false,
    volume: 50,
    muted: false,
    ended: false,
    failed: false,
  });
});

test('playing: the advanced position never goes past the duration', () => {
  assert.equal(chromecastPlayback(status({ playerState: 'playing', streamPosition: 99 }), 5000).position, 100);
});

test('paused: the position stays where the status said and paused is true', () => {
  const result = chromecastPlayback(status({ playerState: 'paused' }), 5000);
  assert.equal(result.position, 10);
  assert.equal(result.paused, true);
  assert.equal(result.ended, false);
});

test('buffering and loading are not paused and do not advance', () => {
  for (const playerState of ['buffering', 'loading']) {
    const result = chromecastPlayback(status({ playerState }), 5000);
    assert.equal(result.paused, false, playerState);
    assert.equal(result.position, 10, playerState);
  }
});

test('IDLE + FINISHED means the video ended', () => {
  const result = chromecastPlayback(status({ playerState: 'idle', idleReason: 'finished', streamPosition: 100 }), 0);
  assert.equal(result.ended, true);
  assert.equal(result.failed, false);
  assert.equal(result.position, 100);
});

test('IDLE + ERROR means the TV could not play it', () => {
  const result = chromecastPlayback(status({ playerState: 'idle', idleReason: 'error' }), 0);
  assert.equal(result.failed, true);
  assert.equal(result.ended, false);
});

test('IDLE after a stop or another load is neither ended nor failed, and reports no position', () => {
  for (const idleReason of ['cancelled', 'interrupted', undefined]) {
    const result = chromecastPlayback(status({ playerState: 'idle', idleReason }), 0);
    assert.equal(result.ended, false, String(idleReason));
    assert.equal(result.failed, false, String(idleReason));
    assert.equal(result.position, null, String(idleReason));
  }
});

test('a missing, zero or infinite duration is unknown', () => {
  for (const mediaInfo of [undefined, { streamDuration: 0 }, { streamDuration: -1 }, { streamDuration: Infinity }]) {
    const result = chromecastPlayback(status({ playerState: 'playing', mediaInfo }), 1000);
    assert.equal(result.duration, null);
    assert.equal(result.position, 11);
  }
});

test('stream volume 0-1 becomes 0-100 and mute is reported', () => {
  const result = chromecastPlayback(status({ playerState: 'paused', volume: 0.333, isMuted: true }), 0);
  assert.equal(result.volume, 33);
  assert.equal(result.muted, true);
});

test('video devices: a speaker without VideoOut is left out, a TV or an unreported device is kept', () => {
  assert.equal(isVideoDevice(['AudioOut']), false);
  assert.equal(isVideoDevice(['VideoOut', 'AudioOut']), true);
  assert.equal(isVideoDevice([]), true);
});
