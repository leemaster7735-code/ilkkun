import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Capacitor } from '@capacitor/core';
import {
  ensureNativeCameraPermission,
  NATIVE_CAMERA_PERMISSION_DENIED_KO,
} from '../native/nativeAppPermissions';

export async function takePhotoBase64(): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) {
    // 웹 환경에서는 input file로 대체하는 것이 좋지만,
    // Capacitor Camera 웹 플러그인이 깔려 있다면 작동할 수도 있습니다.
    // 보통 PWA 요소가 필요합니다.
    try {
      const image = await Camera.getPhoto({
        quality: 80,
        allowEditing: false,
        resultType: CameraResultType.Base64,
        source: CameraSource.Camera,
      });
      return image.base64String ? `data:image/${image.format};base64,${image.base64String}` : null;
    } catch (e) {
      console.error('카메라 에러:', e);
      return null;
    }
  }

  try {
    const cam = await ensureNativeCameraPermission({ prompt: true });
    if (cam === 'denied') {
      console.warn(NATIVE_CAMERA_PERMISSION_DENIED_KO);
      return null;
    }
    const image = await Camera.getPhoto({
      quality: 80,
      allowEditing: false,
      resultType: CameraResultType.Base64,
      source: CameraSource.Camera,
    });
    return image.base64String ? `data:image/${image.format};base64,${image.base64String}` : null;
  } catch (e) {
    console.error('카메라 모바일 에러:', e);
    return null;
  }
}
