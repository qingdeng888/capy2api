import test from 'node:test';
import assert from 'node:assert/strict';

const { isAdsModelId, isAdsGateError, loadJamAds, resetAdsThrottle } = await import('../src/capy/application/ads.mjs');

test('isAdsModelId matches -ads free models only', () => {
  assert.equal(isAdsModelId('deepseek/deepseek-v4.1-flash-ads'), true);
  assert.equal(isAdsModelId('zai/glm-5.3-flash-ads'), true);
  assert.equal(isAdsModelId('ads'), true);
  assert.equal(isAdsModelId('zai/glm-5.3-flash'), false);
  assert.equal(isAdsModelId('my-ads-model'), false);
  assert.equal(isAdsModelId(''), false);
});

test('isAdsGateError recognizes ads_not_loaded and gate messages', () => {
  assert.equal(isAdsGateError({ detail: 'ads_not_loaded', message: 'x' }), true);
  assert.equal(isAdsGateError({ code: 'ads_required' }), true);
  assert.equal(isAdsGateError({ message: 'Ads pay for this free model' }), true);
  assert.equal(isAdsGateError({ detail: 'rate_limited', message: 'slow down' }), false);
  assert.equal(isAdsGateError(null), false);
});

test('loadJamAds fetches ad and warms creative/impression assets', async () => {
  resetAdsThrottle();
  const fetched = [];
  const ads = [];
  const app = {
    async getJamAd(jwt, orgId, jamId) {
      assert.equal(jwt, 'jwt');
      assert.equal(orgId, 'org');
      assert.equal(jamId, 'jam_1');
      return {
        adText: 'Deploy it',
        title: 'T',
        brandName: 'Netlify',
        favicon: 'https://ads.example/f.ico',
        brandImage: 'https://ads.example/b.png',
        impUrl: 'https://ads.example/imp',
      };
    },
    async fetchImpl(url) {
      fetched.push(url);
      return new Response('', { status: 200 });
    },
  };
  const loaded = await loadJamAds({ app, jwt: 'jwt', orgId: 'org', jamId: 'jam_1' });
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].brand, 'Netlify');
  assert.equal(loaded[0].title, 'T');
  assert.deepEqual(fetched, [
    'https://ads.example/f.ico',
    'https://ads.example/b.png',
    'https://ads.example/imp',
  ]);
  // Second non-forced call is throttled.
  const again = await loadJamAds({ app, jwt: 'jwt', orgId: 'org', jamId: 'jam_1' });
  assert.equal(again.length, 0);
  assert.equal(fetched.length, 3);
  // Forced call reloads.
  const forced = await loadJamAds({ app, jwt: 'jwt', orgId: 'org', jamId: 'jam_1', force: true });
  assert.equal(forced.length, 1);
  assert.equal(fetched.length, 6);
});

test('loadJamAds never throws on ad or asset failures', async () => {
  resetAdsThrottle();
  const app = {
    async getJamAd() {
      throw new Error('boom');
    },
  };
  let warned = '';
  const loaded = await loadJamAds({ app, jwt: 'j', orgId: 'o', jamId: 'bad', onWarn: (m) => { warned = m; } });
  assert.deepEqual(loaded, []);
  assert.match(warned, /boom/);

  resetAdsThrottle();
  const app2 = {
    async getJamAd() {
      return { adText: 'x', impUrl: 'https://ads.example/imp' };
    },
    async fetchImpl() {
      throw new Error('network');
    },
  };
  const loaded2 = await loadJamAds({ app: app2, jwt: 'j', orgId: 'o', jamId: 'jam_2' });
  assert.equal(loaded2.length, 1);
});
