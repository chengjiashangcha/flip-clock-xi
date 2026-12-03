import { UIAbility } from '@kit.AbilityKit';
import { window } from '@kit.ArkUI';

export default class EntryAbility extends UIAbility {
  onWindowStageCreate(stage: window.WindowStage): void {
    AppStorage.setOrCreate<window.Window>('clockWindow', stage.getMainWindowSync());
    stage.loadContent('pages/Index');
  }
}
