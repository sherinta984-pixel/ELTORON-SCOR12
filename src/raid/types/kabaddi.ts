export type VfxTriggerType =
  | 'do_or_die'
  | 'super_tackle'
  | 'timeout'
  | 'last_5_min'
  | 'last_4_min'
  | 'last_3_min'
  | 'last_2_min'
  | 'last_1_min';

export type OverlayPosition = 'bottom-center' | 'top-center' | 'bottom-left' | 'bottom-right';

export type PreviewBackdrop = 'match' | 'transparent' | 'chroma';

export interface TriggerDurations {
  do_or_die: number; // seconds, 0 means manual hold
  super_tackle: number; // seconds, 0 means manual hold
  timeout: number; // seconds, 0 means manual hold
  last_5_min: number;
  last_4_min: number;
  last_3_min: number;
  last_2_min: number;
  last_1_min: number;
}

export interface OverlaySettings {
  position: OverlayPosition;
  scale: number; // percentage 80 - 125
  soundEnabled: boolean;
  durations: TriggerDurations;
}

export interface ActiveVfxEvent {
  id: string;
  type: VfxTriggerType;
  triggeredAt: number;
  durationSec: number; // 0 = indefinite hold until cleared
  colorIndex?: number;
}

export type ObsConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface ObsScene {
  sceneName: string;
  sceneIndex: number;
}

export interface ObsSceneItem {
  sceneItemId: number;
  sourceName: string;
  sceneItemEnabled: boolean;
}

export interface TriggerObsAction {
  broadcastCustomEvent: boolean;
  switchScene: string; // '' = none
  toggleSourceScene: string; // '' = none
  toggleSourceId: number | null;
  toggleSourceName: string;
  autoHideSourceAfterTrigger: boolean;
}

export type TriggerObsBindings = Record<VfxTriggerType, TriggerObsAction>;

export interface ObsConfig {
  host: string;
  port: number;
  password: string;
  autoConnect: boolean;
  bindings: TriggerObsBindings;
}
