import assert from 'node:assert/strict';
import test from 'node:test';
import { AppView } from '../../types';
import {
  isLoggedOutAuthSurface,
  resolveLoggedOutHardwareBack,
  resolveLoggedOutView,
  sanitizeDisplayLoginName,
} from './loggedOutNavigation';

test('비로그인 허용 화면은 로그인·가입·스플래시뿐', () => {
  assert.equal(isLoggedOutAuthSurface(AppView.MOBILE_LOGIN), true);
  assert.equal(isLoggedOutAuthSurface(AppView.MOBILE_SIGNUP), true);
  assert.equal(isLoggedOutAuthSurface(AppView.MOBILE_DASHBOARD), false);
  assert.equal(isLoggedOutAuthSurface(AppView.MOBILE_JOB_POSTING), false);
});

test('비로그인에서 회원 화면은 로그인으로 되돌림', () => {
  assert.equal(resolveLoggedOutView(AppView.MOBILE_DASHBOARD), AppView.MOBILE_LOGIN);
  assert.equal(resolveLoggedOutView(AppView.MOBILE_MY_INFO), AppView.MOBILE_LOGIN);
  assert.equal(resolveLoggedOutView(AppView.MOBILE_LOGIN), AppView.MOBILE_LOGIN);
  assert.equal(resolveLoggedOutView(AppView.MOBILE_ROLE_SELECT), AppView.MOBILE_ROLE_SELECT);
});

test('로그아웃 후 뒤로가기 — 로그인에서는 종료, 그 외는 로그인만', () => {
  assert.equal(resolveLoggedOutHardwareBack(AppView.MOBILE_LOGIN), 'exit');
  assert.equal(resolveLoggedOutHardwareBack(AppView.MOBILE_SPLASH), 'exit');
  assert.equal(resolveLoggedOutHardwareBack(AppView.MOBILE_DASHBOARD), 'login');
  assert.equal(resolveLoggedOutHardwareBack(AppView.MOBILE_JOB_POSTING), 'login');
  assert.equal(resolveLoggedOutHardwareBack(AppView.MOBILE_SIGNUP), 'login');
});

test('헤더 로그인명에서 Guest 폴백은 숨김', () => {
  assert.equal(sanitizeDisplayLoginName('Guest'), '');
  assert.equal(sanitizeDisplayLoginName('guest'), '');
  assert.equal(sanitizeDisplayLoginName(''), '');
  assert.equal(sanitizeDisplayLoginName('홍길동'), '홍길동');
});
