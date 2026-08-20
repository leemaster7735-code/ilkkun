import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGujikListingDetailMapProps,
  buildGujikListingDetailMapRenderPlan,
  resolveGujikDetailMapState,
} from './gujikMatchMap';
import { isGujikMenuOwner } from './gujikMenuRules';

const registrantGeo = { lat: 37.5, lng: 127.0 };
const viewerGeo = { lat: 37.6108543, lng: 127.0314086 };

test('isGujikMenuOwner — authorMemberNo when list strips authorUserId', () => {
  assert.equal(
    isGujikMenuOwner(
      { authorMemberNo: 'IL-20260507-9140558', name: '이삼범' },
      {
        userName: '다른표시명',
        authUserId: 'leemaster4879',
        memberNo: 'IL-20260507-9140558',
        role: 'Worker',
      },
    ),
    true,
  );
});

test('buildGujikListingDetailMapProps — owner registrant-only 출발지', () => {
  const props = buildGujikListingDetailMapProps({
    item: { authorUserId: 'worker1' },
    isOwner: true,
    registrantSignupAddress: '서울 강북구 월계로',
    registrantSignupGeo: registrantGeo,
  });
  assert.equal(props.workplaceAddress, '서울 강북구 월계로');
  assert.equal(props.originAddress, '');
  assert.equal(props.routeLineHidden, true);
});

test('buildGujikListingDetailMapProps — viewer 출발=등록자 도착=열람회원', () => {
  const props = buildGujikListingDetailMapProps({
    item: { authorUserId: 'worker1' },
    isOwner: false,
    registrantSignupAddress: '서울 강북구 월계로',
    registrantSignupGeo: registrantGeo,
    viewerSignupAddress: '서울 강북구 노해로 3',
    viewerSignupGeo: viewerGeo,
  });
  assert.equal(props.originAddress, '서울 강북구 월계로');
  assert.deepEqual(props.originCoords, registrantGeo);
  assert.equal(props.workplaceAddress, '서울 강북구 노해로 3');
  assert.deepEqual(props.workplaceCoords, viewerGeo);
  assert.equal(props.routeLineHidden, false);
});

test('buildGujikListingDetailMapRenderPlan — owner single 출발지', () => {
  const plan = buildGujikListingDetailMapRenderPlan({
    isOwner: true,
    registrantAddress: '서울 강북구 월계로',
    registrantCoords: registrantGeo,
  });
  assert.equal(plan.twoPointRoute, false);
  assert.equal(plan.badgeLabel, '출발지');
  assert.equal(plan.pinAddress, '서울 강북구 월계로');
  assert.deepEqual(plan.pinCoords, registrantGeo);
});

test('buildGujikListingDetailMapRenderPlan — viewer two-point 출발/도착', () => {
  const plan = buildGujikListingDetailMapRenderPlan({
    isOwner: false,
    registrantAddress: '서울 강북구 월계로',
    registrantCoords: registrantGeo,
    viewerAddress: '서울 강북구 노해로 3',
    viewerCoords: viewerGeo,
  });
  assert.equal(plan.twoPointRoute, true);
  assert.equal(plan.badgeLabel, '도착지');
  assert.equal(plan.originAddress, '서울 강북구 월계로');
  assert.equal(plan.pinAddress, '서울 강북구 노해로 3');
  assert.deepEqual(plan.pinCoords, viewerGeo);
});

test('buildGujikListingDetailMapRenderPlan — viewer dest equals registrant shows single 출발지', () => {
  const plan = buildGujikListingDetailMapRenderPlan({
    isOwner: false,
    registrantAddress: '서울 강북구 월계로',
    registrantCoords: registrantGeo,
    viewerAddress: '서울 강북구 월계로',
    viewerCoords: registrantGeo,
  });
  assert.equal(plan.twoPointRoute, false);
  assert.equal(plan.showMap, true);
  assert.equal(plan.badgeLabel, '출발지');
  assert.equal(plan.pinAddress, '서울 강북구 월계로');
});

test('buildGujikListingDetailMapRenderPlan — viewer without dest shows origin-only', () => {
  const plan = buildGujikListingDetailMapRenderPlan({
    isOwner: false,
    registrantAddress: '서울 강북구 월계로',
    registrantCoords: registrantGeo,
    viewerAddress: '',
  });
  assert.equal(plan.twoPointRoute, false);
  assert.equal(plan.showMap, true);
  assert.equal(plan.badgeLabel, '출발지');
  assert.equal(plan.pinAddress, '서울 강북구 월계로');
});

test('buildGujikListingDetailMapRenderPlan — viewer geo-only dest still two-point', () => {
  const plan = buildGujikListingDetailMapRenderPlan({
    isOwner: false,
    registrantAddress: '서울 강북구 월계로',
    registrantCoords: registrantGeo,
    viewerAddress: '',
    viewerCoords: viewerGeo,
  });
  assert.equal(plan.twoPointRoute, true);
  assert.equal(plan.badgeLabel, '도착지');
  assert.equal(plan.originAddress, '서울 강북구 월계로');
  assert.deepEqual(plan.pinCoords, viewerGeo);
});

test('buildGujikListingDetailMapProps — viewer geo from authUserId profile cache', () => {
  const props = buildGujikListingDetailMapProps({
    item: { authorUserId: 'worker1' },
    isOwner: false,
    authUserId: 'corp1',
    mySignupAddress: '서울 강북구 노해로 3',
    registrantSignupAddress: '서울 강북구 월계로',
    registrantSignupGeo: registrantGeo,
    viewerSignupGeo: viewerGeo,
  });
  assert.deepEqual(props.workplaceCoords, viewerGeo);
  const plan = buildGujikListingDetailMapRenderPlan({
    isOwner: false,
    registrantAddress: props.originAddress,
    registrantCoords: props.originCoords,
    viewerAddress: props.workplaceAddress,
    viewerCoords: props.workplaceCoords,
  });
  assert.equal(plan.twoPointRoute, true);
});

test('buildGujikListingDetailMapRenderPlan — viewer address-only dest still two-point', () => {
  const plan = buildGujikListingDetailMapRenderPlan({
    isOwner: false,
    registrantAddress: '서울 강북구 월계로',
    registrantCoords: registrantGeo,
    viewerAddress: '서울 강북구 노해로 3 (평익타워) 1층',
  });
  assert.equal(plan.twoPointRoute, true);
  assert.equal(plan.originAddress, '서울 강북구 월계로');
  assert.equal(plan.pinAddress, '서울 강북구 노해로 3 (평익타워) 1층');
});

test('buildGujikListingDetailMapRenderPlan — viewer addr must not become registrant origin via props', () => {
  const props = buildGujikListingDetailMapProps({
    item: { authorUserId: 'worker1' },
    isOwner: false,
    mySignupAddress: '서울 강북구 노해로 3',
    registrantSignupAddress: '서울 강북구 월계로',
    registrantSignupGeo: registrantGeo,
  });
  assert.equal(props.originAddress, '서울 강북구 월계로');
  assert.equal(props.workplaceAddress, '서울 강북구 노해로 3');
  assert.notEqual(props.originAddress, props.workplaceAddress);

  const correctPlan = buildGujikListingDetailMapRenderPlan({
    isOwner: false,
    registrantAddress: props.originAddress,
    registrantCoords: props.originCoords,
    viewerAddress: props.workplaceAddress,
    viewerCoords: props.workplaceCoords,
  });
  assert.equal(correctPlan.twoPointRoute, true);
  assert.equal(correctPlan.badgeLabel, '도착지');
  assert.equal(correctPlan.originAddress, '서울 강북구 월계로');
  assert.equal(correctPlan.pinAddress, '서울 강북구 노해로 3');

  const buggyPlan = buildGujikListingDetailMapRenderPlan({
    isOwner: false,
    registrantAddress: props.workplaceAddress,
    viewerAddress: props.workplaceAddress,
  });
  assert.equal(buggyPlan.badgeLabel, '출발지');
  assert.notEqual(buggyPlan.badgeLabel, '도착지');
});

test('resolveGujikDetailMapState — viewer geo-only enables showTwoPointMap', () => {
  const mapProps = buildGujikListingDetailMapProps({
    item: { authorUserId: 'worker1' },
    isOwner: false,
    authUserId: 'leemaster7735',
    registrantSignupAddress: '서울 강북구 월계로',
    registrantSignupGeo: registrantGeo,
    viewerSignupGeo: viewerGeo,
  });
  const state = resolveGujikDetailMapState({
    isOwner: false,
    open: true,
    hasItem: true,
    viewerUid: 'leemaster7735',
    registrantFetchDone: true,
    viewerFetchDone: true,
    registrantBundle: { address: '서울 강북구 월계로', geo: registrantGeo },
    viewerBundle: { address: '', geo: viewerGeo },
    mySignupAddress: '',
    mapProps,
  });
  assert.equal(state.showTwoPointMap, true);
  assert.equal(state.plan.twoPointRoute, true);
  assert.equal(state.viewerEndpointMissing, false);
});

test('buildGujikListingDetailMapProps — owner geo-only registrant shows map', () => {
  const props = buildGujikListingDetailMapProps({
    item: { authorUserId: 'worker1' },
    isOwner: true,
    registrantSignupGeo: registrantGeo,
  });
  assert.equal(props.workplaceAddress, '');
  assert.deepEqual(props.workplaceCoords, registrantGeo);
  assert.equal(props.showMap, true);

  const plan = buildGujikListingDetailMapRenderPlan({
    isOwner: true,
    registrantAddress: '',
    registrantCoords: registrantGeo,
  });
  assert.equal(plan.showMap, true);
  assert.deepEqual(plan.pinCoords, registrantGeo);
});

test('buildGujikListingDetailMapRenderPlan — non-geocodable-looking signup address still shows map', () => {
  const shortAddr = 'ㄱ';
  assert.equal(
    buildGujikListingDetailMapRenderPlan({
      isOwner: true,
      registrantAddress: shortAddr,
    }).showMap,
    true,
  );

  const plan = buildGujikListingDetailMapRenderPlan({
    isOwner: true,
    registrantAddress: '101호',
  });
  assert.equal(plan.showMap, true);
  assert.equal(plan.pinAddress, '101호');
});

test('resolveGujikDetailMapState — owner fallback when API returns empty', () => {
  const mapProps = buildGujikListingDetailMapProps({
    item: { authorUserId: 'worker1' },
    isOwner: true,
    mySignupAddress: '서울 강북구 월계로 123',
  });
  const state = resolveGujikDetailMapState({
    isOwner: true,
    open: true,
    hasItem: true,
    viewerUid: 'worker1',
    registrantFetchDone: true,
    viewerFetchDone: true,
    registrantBundle: { address: '서울 강북구 월계로 123' },
    mySignupAddress: '서울 강북구 월계로 123',
    mapProps,
  });
  assert.equal(state.plan.showMap, true);
  assert.equal(state.registrantAddress, '서울 강북구 월계로 123');
  assert.equal(state.mapAddressReady, true);
});

test('resolveGujikDetailMapState — listing snapshot when bundle empty', () => {
  const mapProps = buildGujikListingDetailMapProps({
    item: {
      authorUserId: 'worker1',
      registrantSignupAddress: '서울 강북구 월계로3길 26 1층',
    },
    isOwner: true,
  });
  const state = resolveGujikDetailMapState({
    isOwner: true,
    open: true,
    hasItem: true,
    viewerUid: 'worker1',
    registrantFetchDone: true,
    viewerFetchDone: true,
    registrantBundle: null,
    listingRegistrantSignupAddress: '서울 강북구 월계로3길 26 1층',
    mySignupAddress: '',
    mapProps,
  });
  assert.equal(state.plan.showMap, true);
  assert.equal(state.registrantAddress, '서울 강북구 월계로3길 26 1층');
});

test('resolveGujikDetailMapState — addressUnresolved when no endpoints', () => {
  const mapProps = buildGujikListingDetailMapProps({
    item: { authorUserId: 'worker1' },
    isOwner: true,
  });
  const state = resolveGujikDetailMapState({
    isOwner: true,
    open: true,
    hasItem: true,
    viewerUid: 'worker1',
    registrantFetchDone: true,
    viewerFetchDone: true,
    registrantBundle: null,
    listingRegistrantSignupAddress: '',
    mySignupAddress: '',
    mapProps,
  });
  assert.equal(state.plan.showMap, false);
  assert.equal(state.addressUnresolved, true);
});
