/** UI 内部共享的小类型。不参与规则判定，只描述"要显示什么"。 */
import type { Verdict } from '../core/types.ts';
import type { LeadTarget } from '../core/leads.ts';
import type { FinaleChoice } from '../core/story.ts';

export type LogKind = 'line' | 'quote' | 'action' | 'system';

export interface LogEntry {
  kind: LogKind;
  text: string;
}

/**
 * 视图可以调用的全部动作。视图不判断规则，只把"玩家点了什么"交回去。
 * 这条纪律和 CLI 一样：谁有罪、判对判错，一律由 core 回答。
 */
export interface UiActions {
  askPerson(p: number): void;
  surveyLoc(L: number): void;
  confrontPerson(p: number): void;
  followUp(p: number): void;
  examineConfession(): void;
  checkTime(): void;

  openBoard(): void;
  openLeads(): void;
  openRules(): void;
  openArchive(): void;
  openVerdict(): void;
  closeModal(): void;
  focusLead(target: LeadTarget): void;

  verdictChoose(kind: 'accuse' | 'suspend' | 'bury'): void;
  verdictTarget(p: number): void;
  verdictConfirm(): void;
  verdictBack(): void;
  judge(v: Verdict): void;

  toggleSound(): void;
  nextCase(): void;
  backToTitle(): void;
  startCampaign(): void;
  continueCampaign(): void;
  startFree(seed: number): void;
  restartFlow(): void;
  confirmRestart(): void;
  viewEnding(): void;
  chooseFinale(kind: FinaleChoice): void;

}
