import { webview } from '@kit.ArkWeb';
import { window } from '@kit.ArkUI';
import { audio } from '@kit.AudioKit';

class ClockBridge {
  immersive: boolean = false;
  backHandled: boolean = false;

  platform(): string {
    return 'harmony';
  }

  setOrientation(value: string): void {
    const host = AppStorage.get<window.Window>('clockWindow');
    if (!host) {
      return;
    }
    let orientation: window.Orientation = window.Orientation.AUTO_ROTATION;
    if (value === 'portrait') {
      orientation = window.Orientation.PORTRAIT;
    } else if (value === 'landscape') {
      orientation = window.Orientation.LANDSCAPE;
    }
    host.setPreferredOrientation(orientation).catch(() => {});
  }

  setAwake(enabled: boolean): void {
    AppStorage.get<window.Window>('clockWindow')?.setWindowKeepScreenOn(enabled).catch(() => {});
  }

  setImmersive(enabled: boolean): void {
    this.immersive = enabled;
    const bars: window.SystemBarType[] = enabled ? [] : ['status', 'navigation'];
    AppStorage.get<window.Window>('clockWindow')?.setWindowSystemBarEnable(bars).catch(() => {});
  }

  setBackHandled(enabled: boolean): void {
    this.backHandled = enabled;
  }

  hasHeadphones(): boolean {
    const devices = audio.getAudioManager().getRoutingManager().getDevicesSync(audio.DeviceFlag.OUTPUT_DEVICES_FLAG);
    return devices.some((device: audio.AudioDeviceDescriptor) =>
      device.deviceType === audio.DeviceType.WIRED_HEADSET ||
      device.deviceType === audio.DeviceType.WIRED_HEADPHONES ||
      device.deviceType === audio.DeviceType.USB_HEADSET ||
      device.deviceType === audio.DeviceType.BLUETOOTH_A2DP ||
      device.deviceType === audio.DeviceType.BLUETOOTH_SCO);
  }
}

@Entry
@Component
struct Index {
  private controller: webview.WebviewController = new webview.WebviewController();
  private bridge: ClockBridge = new ClockBridge();
  private routing: audio.AudioRoutingManager = audio.getAudioManager().getRoutingManager();
  private audioListener: (event: audio.DeviceChangeAction) => void = (event: audio.DeviceChangeAction): void => {
    if (event.type === audio.DeviceChangeType.DISCONNECT && !this.bridge.hasHeadphones()) {
      this.controller.runJavaScript('window.audioRouteLost && window.audioRouteLost()').catch(() => {});
    }
  };

  aboutToAppear(): void {
    this.routing.on('deviceChange', audio.DeviceFlag.OUTPUT_DEVICES_FLAG, this.audioListener);
  }

  aboutToDisappear(): void {
    this.routing.off('deviceChange', this.audioListener);
  }

  onBackPress(): boolean {
    if (this.bridge.immersive && !this.bridge.backHandled) {
      return false;
    }
    this.controller.runJavaScript('window.clockReturn && window.clockReturn()').catch(() => {});
    return true;
  }

  build() {
    Web({ src: $rawfile('index.html'), controller: this.controller })
      .width('100%')
      .height('100%')
      .javaScriptAccess(true)
      .domStorageAccess(true)
      .javaScriptProxy({
        object: this.bridge,
        name: 'NativeClock',
        methodList: ['platform', 'setOrientation', 'setAwake', 'setImmersive', 'setBackHandled', 'hasHeadphones'],
        controller: this.controller
      })
  }
}
