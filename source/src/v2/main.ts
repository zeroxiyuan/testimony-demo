import { LOCS, SLOTS } from '../core/constants.ts';
import { Session } from '../core/session.ts';
import { CASE_BRIEFS, CASE_SCRIPTS, LORE, TOWN } from './data.ts';
import { castify, clockText, durationText, person, personName, THREADS, V2Game } from './state.ts';
import type { V2Case } from './state.ts';

type Screen = 'menu' | 'prologue' | 'board' | 'case' | 'archive' | 'field';
interface SaveSlot {
  at: string;
  day: number;
  slot: number;
  title: string;
  snapshot: unknown;
}
type Modal = null | { kind: 'intro'; id: number } | { kind: 'lore'; id: string } | { kind: 'talk'; p: number } | { kind: 'place'; L: number } | { kind: 'bystander'; b: string } | { kind: 'advocate' } | { kind: 'town' } | { kind: 'verdict' } | { kind: 'epilogue'; text: string[]; title: string } | { kind: 'event' } | { kind: 'ach' } | { kind: 'help' } | { kind: 'ending' } | { kind: 'posttalk'; p?: number; b?: string } | { kind: 'archive-index' } | { kind: 'prior'; id: number } | { kind: 'deduction' } | { kind: 'settings' } | { kind: 'saves' } | { kind: 'confirm'; action: 'wait' | 'submit' | 'reopen'; id?: number };

declare global {
  interface Window {
    v2Win?: { minimize(): void; toggleMax(): void; close(): void };
    v2OnBackground?: (cb: (hidden: boolean) => void) => void;
    __v2SaveNow?: () => void;
    __v2AppBackground?: (hidden: boolean) => void;
    __v2HandleBack?: () => boolean;
    __v2Booted?: boolean;
    __v2LastError?: string;
    __v2ShowBootError?: (message: string) => void;
    __v2test?: {
      answers(): unknown; audioState(): unknown; placements(): unknown;
      allPlacements(): unknown; caseInfo(): unknown; achievementState(): unknown;
    };
  }
}

const app = document.getElementById('app')!;
const QUERY = new URLSearchParams(location.search);
const DEMO = QUERY.has('demo');
const MOBILE = /Android/i.test(navigator.userAgent) || QUERY.has('mobile');
const GAME_DAYS = DEMO ? 2 : 6;
const GAME_CASES = DEMO ? 2 : 6;
if (MOBILE) document.body.classList.add('mobile');
let game = new V2Game(1, GAME_DAYS, GAME_CASES, QUERY.has('test'));
let screen: Screen = 'menu';
let drawerOpen = false;
type VerdictKind = 'accuse' | 'suspend' | 'bury';
let verdictDraft: { kind: VerdictKind | null; target: number | null } = { kind: null, target: null };
let archiveEp: ReturnType<V2Game['judge']> = null;
let archiveVerdict: Parameters<V2Game['judge']>[1] | null = null;
let archiveWalkNote = '';
let reviewMode = false;
let postMode = false;
let postAsked: string[] = [];
let postTurns: Record<string, { q: string; a: string }[]> = {};
let deduction: { time: number | null; scene: number | null; special?: number | null; evidence?: string | null; method?: number | null; culprit?: number | null; timeline?: number[]; hintTarget?: string | null; hintLevel?: number } = { time: null, scene: null, special: null, evidence: null, method: null, culprit: null, timeline: [], hintTarget: null, hintLevel: 0 };
let deductionError = '';
let modalWasOpen = false;
let modalScrollY = 0;
/** 判后追问花掉了跨天的时间：等玩家关闭当前对话后，再进入下一案。 */
let pendingPostAdvance: number | null = null;
function resetDeduction(): void {
  deduction = { time: null, scene: null, special: null, evidence: null, method: null, culprit: null, timeline: [], hintTarget: null, hintLevel: 0 };
  deductionError = '';
  verdictDraft = { kind: null, target: null };
}
function rotate<T>(arr: T[], n: number): T[] {
  if (!arr.length) return arr;
  const k = ((n % arr.length) + arr.length) % arr.length;
  return [...arr.slice(k), ...arr.slice(0, k)];
}
function timelineFor(c: V2Case) { return CASE_TIMELINE[CASE_SCRIPTS[c.id]?.id ?? ''] ?? []; }
function methodQuiz(c: V2Case) {
  const raw = CASE_METHOD_QUIZ[CASE_SCRIPTS[c.id]?.id ?? ''];
  if (!raw) return null;
  const options = rotate(raw.options, c.id + 2);
  return { ...raw, options, answer: options.indexOf(raw.options[raw.answer]!) };
}
let sideFree = false;
const WALK_LINES = [
  '供销社门口有人在晒豆子。看见你，话头停了一下。',
  '井台边的水渍干了，石板缝里留着一圈白印。',
  '粮站的钟慢了一刻钟，没人去调。',
  '有个孩子在墙上画车，画到一半被大人领走。',
  '法院后院的收音机在播天气预报，声音断断续续。',
];
let modal: Modal = null;
let record: { loop: number; endings: string[]; achievements: string[]; lastRun: unknown; run?: unknown; slots?: (SaveSlot | null)[] } | null = null;
let musicOn = true;
let settings = { zoom: MOBILE ? 1 : 1.2, volume: 0.24 };
try { const raw = localStorage.getItem('testimony.v2.settings'); if (raw) Object.assign(settings, JSON.parse(raw)); } catch { /* ignore */ }
let testMode = QUERY.has('test');
/** 新现场体验：正常游玩默认启用；自动化测试与 ?classic=1 保留经典卷宗界面。 */
const FIELD_UI = !QUERY.has('classic') && (QUERY.has('field') || !testMode);
let music: HTMLAudioElement | null = null;
let appInBackground = false;
let eventLines: string[] = [];
let placeLines: string[] = [];
let bystanderWho = '';
let advocateTurns: { who: 'you' | 'them'; text: string }[] = [];
let introSeenThisSession = new Set<number>();

type EvidenceSource = { kind: 'scene' } | { kind: 'M' } | { kind: 'ask'; p: number };
interface EvidenceDef {
  id: string;
  name: string;
  desc: string;
  source: EvidenceSource;
  key?: boolean;
}

const CASE_EVIDENCE: Record<string, EvidenceDef[]> = {
  well: [
    { id: 'well-page', name: '被撕的账页', desc: '账页边缘留着撕痕，数目停在“七百四十”。', source: { kind: 'ask', p: 0 }, key: true },
    { id: 'well-bowl', name: '药碗', desc: '碗底残着乌头碱的苦味，碗沿只有死者自己的指纹。', source: { kind: 'scene' } },
    { id: 'well-shoe', name: '沾泥的棉鞋', desc: '鞋底沾着石场旧路的白灰，和账页上的灰一样。', source: { kind: 'scene' } },
    { id: 'well-ticket', name: '半张粮票', desc: '粮票被井水泡皱了，背面写着别人的名字，和本案对不上。', source: { kind: 'scene' } },
    { id: 'well-abacus', name: '旧算盘', desc: '算盘珠上全是灰，最后几档却被人摸得发亮。', source: { kind: 'ask', p: 0 } },
  ],
  moved: [
    { id: 'moved-key', name: '带编号的钥匙', desc: '钥匙在死者口袋里，锁孔却没有撬痕。', source: { kind: 'scene' }, key: true },
    { id: 'moved-drag', name: '拖痕照片', desc: '拖痕从车库一直延伸到另一处地面。', source: { kind: 'M' } },
    { id: 'moved-sack', name: '空麻袋', desc: '袋口沾着煤气味道，印着粮站旧字。', source: { kind: 'scene' } },
    { id: 'moved-straw', name: '车斗稻草', desc: '稻草底下有煤灰，也有几粒不属于车库的谷壳。', source: { kind: 'scene' } },
    { id: 'moved-glove', name: '旧手套', desc: '手套五指都磨破了，指尖没有沾到煤灰。', source: { kind: 'scene' } },
    { id: 'moved-oil', name: '门轴油壶', desc: '油壶是新的，买油的人却说是去年剩下的。', source: { kind: 'M' } },
  ],
  two: [
    { id: 'two-letter', name: '两封自首信', desc: '两封信同一个笔迹，一封替另一封顶罪。', source: { kind: 'ask', p: 0 }, key: true },
    { id: 'two-rope', name: '半截麻绳', desc: '绳结打法不是一个人惯用的手法。', source: { kind: 'scene' } },
    { id: 'two-print', name: '门口的脚印', desc: '一串脚印从屋里退到门口，没有再进去。', source: { kind: 'scene' } },
    { id: 'two-tea', name: '半杯凉茶', desc: '茶杯沿只有一个人的唇印，茶早就凉透了。', source: { kind: 'scene' } },
  ],
  seventh: [
    { id: 'seventh-table', name: '被涂改的救济粮表', desc: '第七个名字被刮掉，纸背还留着压痕。', source: { kind: 'scene' }, key: true },
    { id: 'seventh-ledger', name: '石场旧账', desc: '旧账上有一笔没有签收人的“善后款”。', source: { kind: 'ask', p: 0 } },
    { id: 'seventh-letter', name: '未寄出的信', desc: '邮戳是十二年前，收信人栏空着。', source: { kind: 'scene' } },
    { id: 'seventh-scale', name: '粮站秤砣', desc: '秤砣底下刻着另一个编号，和救济粮无关。', source: { kind: 'scene' } },
    { id: 'seventh-helmet', name: '旧安全帽', desc: '帽里写着十二年前的名字，戴过它的人没回来。', source: { kind: 'M' } },
    { id: 'seventh-brush', name: '涂改毛笔', desc: '笔尖已经干硬，笔杆却被人擦得很干净。', source: { kind: 'scene' } },
  ],
  cabinet: [
    { id: 'cabinet-paper', name: '烧焦的纸片', desc: '纸片背面还看得见“第七个名字”几个字。', source: { kind: 'M' }, key: true },
    { id: 'cabinet-key', name: '柜子钥匙', desc: '钥匙上的划痕是新的，锁却被撬过。', source: { kind: 'ask', p: 0 } },
    { id: 'cabinet-lung', name: '验尸单', desc: '肺里没有烟，人是死后才被烧的。', source: { kind: 'scene' } },
    { id: 'cabinet-shoe', name: '沾泥的鞋', desc: '鞋底沾着后院的泥，尺码却比死者大一号。', source: { kind: 'M' } },
    { id: 'cabinet-ash', name: '后院冷灰', desc: '灰里夹着一小块没烧透的布，和柜里的卷宗皮一样。', source: { kind: 'M' } },
  ],
  lastpage: [
    { id: 'last-account', name: '半张旧存单', desc: '存单上是石场死者的名字，取款签名却是邵明远的笔迹；另一半被撕走了。', source: { kind: 'scene' }, key: true },
    { id: 'last-tea', name: '半盏凉茶', desc: '茶碗底有乌头碱的苦味，碗沿只有韩素梅自己的指纹。', source: { kind: 'scene' } },
    { id: 'last-page', name: '撕剩的户口底册', desc: '被撕掉的那一页，记着一个改过年龄的孩子；压痕还在。', source: { kind: 'scene' } },
    { id: 'last-flask', name: '保温壶', desc: '壶里的茶根有乌头碱的苦味，壶底刻着信用社的编号。', source: { kind: 'ask', p: 2 } },
    { id: 'last-letter', name: '未寄出的信', desc: '信里写：最后一页不在柜子里，在韩老师手里。', source: { kind: 'ask', p: 0 } },
    { id: 'last-film', name: '未送审的胶片', desc: '画面里，韩素梅抱着一个孩子走出卫生院。', source: { kind: 'ask', p: 3 } },
    { id: 'last-coat', name: '暗袋里的地址', desc: '棉袄暗袋里的纸条，写着一个被送走的孩子的新名字。', source: { kind: 'ask', p: 4 } },
  ],
};

const CASE_METHODS: Record<string, string> = {
  well: '毒物与账页',
  moved: '第一现场与搬运痕迹',
  two: '自首与替罪',
  seventh: '粮表与第七个名字',
  cabinet: '焦尸与旧卷宗',
  lastpage: '旧存单与保温壶',
};

const CASE_METHOD_QUIZ: Record<string, { question: string; options: string[]; answer: number }> = {
  well: { question: '死者是怎么中的乌头碱？', options: ['掺在饭碗里', '掺在井水里', '涂在药渣上', '硬灌下去'], answer: 0 },
  moved: { question: '死者是怎么到车库的？', options: ['死后被搬进车库', '在车库中毒', '从车上摔下', '自己走去'], answer: 0 },
  two: { question: '死者的死因是什么？', options: ['勒死', '煤气', '下毒', '烧死'], answer: 0 },
  seventh: { question: '死者的死因是什么？', options: ['煤气', '勒死', '下毒', '烧死'], answer: 0 },
  cabinet: { question: '尸体为什么肺里没有烟？', options: ['死后才被烧', '煤气中毒', '烟被风吹散', '烧的是另一具尸体'], answer: 0 },
  lastpage: { question: '毒是怎么进到韩素梅嘴里的？', options: ['掺在茶里', '掺在饭里', '涂在药渣上', '硬灌下去'], answer: 0 },
};

const CASE_RECON: Record<string, string[]> = {
  well: [
    '死者喝的粥里没有毒，毒在碗里。能让他坐下、低头喝完这碗东西的人，是他认识的人。',
    '账页上少的七百四十块不是家用，是最后一趟车的油钱和车号。撕页的人想藏的不是钱，是那趟车。',
  ],
  moved: [
    '人不是死在车库。半夜里尸体被搬过来，拖痕从另一处一直连到后墙。',
    '钥匙留在死者口袋里，所以锁孔没有撬痕；车门是从里面反锁的，不是凶手走出去的门。',
  ],
  two: [
    '两封自首信只有一个笔迹，却有两个人按了手印。真正动手的人写了第一封，第二封是替罪的人抄的。',
    '半截麻绳和门口的脚印对不上，说明有人只在门口站过，没有进屋。',
  ],
  seventh: [
    '救济粮表上第七个名字被刮掉，不是写错，是有人不想让这个名字继续领粮。',
    '石场旧账里那笔“善后款”没有签收人，十二年前的赔偿和今天的粮表被同一双手按在一起。',
  ],
  cabinet: [
    '人先死，后烧。肺里没有烟，车库也就不是第一现场；拖痕是从后院过来的。',
    '柜子第三层夹层里的旧卷宗不是“失踪”，是有人把十二年前的名单藏了起来。烧焦的纸片只是没烧干净的一角。',
  ],
  lastpage: [
    '茶里的乌头碱不是韩素梅自己放进去的。她等的是那个替她取过旧存单的人——十二年前那笔“善后款”的取款签名是他代签的；存单上却写着石场死者的名字。',
    '有人替他把客厅后窗的插销拨开，又在抽屉上做了撬痕；裁缝铺针线篮里那只茶碗，是有人趁人低头量衣时放进去的。有人留下的胶片和接生记录，才让那页被撕掉的底册重新开口。',
  ],
};


const CASE_TIMELINE: Record<string, string[]> = {
  well: [
    '傍晚，死者喝下那碗粥',
    '夜里，乌头碱发作',
    '林伯川撕下账页',
    '清晨，井台发现尸体',
  ],
  moved: [
    '陈敬和在别处中毒身亡',
    '半夜，尸体被搬进车库',
    '有人把车库门从外面带上',
    '清晨，车库发现尸体',
  ],
  two: [
    '孙聘之被勒死',
    '两个人写下自首信',
    '两个人抢着到法院认罪',
    '法院收下两封自首信',
  ],
  seventh: [
    '十二年前，石场塌方',
    '救济粮表上的第七个名字被涂掉',
    '祝小满开始查那张粮表',
    '祝小满死在车库',
  ],
  cabinet: [
    '十二年前，旧卷宗被藏进柜子夹层',
    '祝小满来法院查十二年前的名单',
    '祝小满死后被烧',
    '车库发现焦尸，夹层被撬空',
  ],
  lastpage: [
    '下午，韩素梅把户口底册锁进抽屉',
    '傍晚，邵明远提着保温壶走进客厅',
    '傍晚七点，乌头碱发作',
    '有人从抽屉里撕走最后一页',
  ],
};


function caseArt(id: string): string {
  return `<div class="case-visual"><img src="assets/art3d/case-${id}.png" alt="" draggable="false" decoding="async"></div>`;
}

function caseArtSvg(id: string): string {
  let scene = '';
  if (id === 'well') {
    scene = `
      <circle cx="760" cy="46" r="30" fill="#d8c59d" opacity=".18"/>
      <path d="M0 128 L180 112 L300 122 L420 106 L580 124 L760 108 L960 128 L960 180 L0 180Z" fill="#120d09"/>
      <path d="M600 104 L612 70 L624 104 M612 70 L612 58" stroke="#7f6237" stroke-width="3" fill="none"/>
      <rect x="648" y="78" width="72" height="56" fill="#211810" stroke="#6f552f"/>
      <path d="M642 78 L684 48 L726 78Z" fill="#2c2016" stroke="#6f552f"/>
      <rect x="674" y="100" width="18" height="34" fill="#a3332a" opacity=".7"/>
      <rect x="100" y="122" width="16" height="44" fill="#7f6237"/>
      <rect x="248" y="118" width="16" height="48" fill="#7f6237"/>
      <path d="M84 120 L108 96 L132 120 M232 116 L256 92 L280 116" fill="#2c2016" stroke="#b39258" stroke-width="2"/>
      <ellipse cx="196" cy="132" rx="76" ry="17" fill="#1b1510" stroke="#b39258" stroke-width="2"/>
      <ellipse cx="196" cy="132" rx="52" ry="10" fill="#0d0a07"/>
      <path d="M196 132 C210 108 224 104 238 102" stroke="#b39258" stroke-width="2" fill="none"/>
      <circle cx="238" cy="102" r="7" fill="#d8c59d" opacity=".5"/>
      <path d="M340 126 C370 118 390 130 420 124" stroke="#a3332a" stroke-width="3" opacity=".45" fill="none"/>
      <path d="M430 136 C458 128 480 140 510 134" stroke="#a3332a" stroke-width="2" opacity=".3" fill="none"/>`;
  } else if (id === 'moved') {
    scene = `
      <rect x="0" y="0" width="960" height="180" fill="#150f0a"/>
      <rect x="500" y="44" width="300" height="100" fill="#1f1710" stroke="#6f552f" stroke-width="2"/>
      <path d="M500 64 L800 64 M500 86 L800 86 M500 108 L800 108 M500 130 L800 130" stroke="#3d2e1c" stroke-width="6"/>
      <rect x="560" y="112" width="180" height="30" rx="8" fill="#0b0907" stroke="#8f6e3c"/>
      <rect x="600" y="98" width="80" height="22" rx="6" fill="#211810"/>
      <circle cx="590" cy="146" r="15" fill="#0b0907" stroke="#8f6e3c"/><circle cx="710" cy="146" r="15" fill="#0b0907" stroke="#8f6e3c"/>
      <path d="M360 150 C420 136 470 142 520 128" stroke="#a3332a" stroke-width="3" opacity=".65" fill="none"/>
      <path d="M330 160 C400 144 470 152 540 136" stroke="#a3332a" stroke-width="2" opacity=".35" fill="none"/>
      <path d="M760 42 L800 42 L790 76 L770 76Z" fill="#b39258" opacity=".5"/>
      <circle cx="780" cy="78" r="30" fill="#d8c59d" opacity=".1"/>
      <path d="M0 150 L300 144 L420 156 L960 150 L960 180 L0 180Z" fill="#0e0a07"/>
      <path d="M70 100 L110 100 L110 56 L160 56" stroke="#6f552f" stroke-width="3" fill="none"/>`;
  } else if (id === 'two') {
    scene = `
      <rect x="0" y="0" width="960" height="180" fill="#17110c"/>
      <rect x="590" y="24" width="240" height="100" fill="#1e1710" stroke="#6f552f"/>
      <path d="M710 24 L710 124 M590 74 L830 74" stroke="#6f552f" stroke-width="2"/>
      <circle cx="710" cy="54" r="18" fill="#d8c59d" opacity=".15"/>
      <rect x="80" y="112" width="480" height="14" fill="#211810" stroke="#6f552f"/>
      <path d="M120 126 L120 180 M520 126 L520 180" stroke="#6f552f" stroke-width="5"/>
      <rect x="180" y="74" width="92" height="38" fill="#e6d9bd" transform="rotate(-7 226 93)"/>
      <rect x="300" y="70" width="92" height="38" fill="#d8c59d" transform="rotate(5 346 89)"/>
      <path d="M200 86 L248 82 M202 96 L252 92 M320 82 L370 86 M320 92 L372 96" stroke="#6f552f" stroke-width="2"/>
      <path d="M400 106 C448 94 490 94 540 112" stroke="#a3332a" stroke-width="4" fill="none" opacity=".75"/>
      <circle cx="540" cy="112" r="11" fill="none" stroke="#a3332a" stroke-width="3" opacity=".75"/>
      <path d="M0 150 C200 140 300 154 520 148 C700 144 800 154 960 146 L960 180 L0 180Z" fill="#100c08"/>`;
  } else if (id === 'seventh') {
    scene = `
      <rect x="0" y="0" width="960" height="180" fill="#16100b"/>
      <path d="M0 96 L140 70 L250 96 L360 78 L490 100 L640 72 L800 98 L960 80 L960 180 L0 180Z" fill="#1b140d"/>
      <rect x="690" y="74" width="120" height="66" fill="#211810" stroke="#6f552f"/>
      <path d="M670 74 L750 36 L830 74Z" fill="#2c2016" stroke="#b39258" stroke-width="2"/>
      <rect x="720" y="104" width="28" height="36" fill="#a3332a" opacity=".55"/>
      <ellipse cx="200" cy="126" rx="44" ry="26" fill="#2c2016" stroke="#8f6e3c"/>
      <ellipse cx="274" cy="126" rx="44" ry="26" fill="#2c2016" stroke="#8f6e3c"/>
      <ellipse cx="348" cy="128" rx="44" ry="24" fill="#2c2016" stroke="#8f6e3c"/>
      <path d="M440 130 L700 130" stroke="#6f552f" stroke-width="4"/>
      <rect x="490" y="70" width="120" height="58" fill="#e6d9bd"/>
      <path d="M504 82 L596 82 M504 94 L596 94 M504 106 L596 106 M504 118 L570 118" stroke="#6f552f" stroke-width="2"/>
      <path d="M540 66 L550 128" stroke="#a3332a" stroke-width="3" opacity=".7"/>
      <path d="M566 66 L576 128" stroke="#a3332a" stroke-width="3" opacity=".7"/>
      <path d="M0 154 C220 148 360 158 560 152 C740 148 840 158 960 150 L960 180 L0 180Z" fill="#0d0906"/>`;
  } else {
    scene = `
      <rect x="0" y="0" width="960" height="180" fill="#150f0a"/>
      <rect x="520" y="28" width="280" height="130" fill="#1c150e" stroke="#6f552f" stroke-width="2"/>
      <rect x="548" y="50" width="224" height="30" fill="#241a11" stroke="#8f6e3c"/>
      <rect x="548" y="86" width="224" height="30" fill="#241a11" stroke="#8f6e3c"/>
      <rect x="548" y="122" width="224" height="30" fill="#2c2016" stroke="#a3332a" stroke-width="2"/>
      <circle cx="560" cy="65" r="3" fill="#b39258"/><circle cx="560" cy="101" r="3" fill="#b39258"/><circle cx="560" cy="137" r="3" fill="#b39258"/>
      <path d="M620 124 L700 116 L746 130 L680 142Z" fill="#e6d9bd" opacity=".9"/>
      <path d="M660 86 C640 60 680 42 672 22 C712 42 720 70 694 92Z" fill="#a3332a" opacity=".55"/>
      <path d="M650 88 C630 72 650 58 652 44 C674 58 680 74 668 94Z" fill="#b39258" opacity=".45"/>
      <rect x="110" y="126" width="320" height="12" fill="#211810" stroke="#6f552f"/>
      <path d="M140 138 L140 180 M400 138 L400 180" stroke="#6f552f" stroke-width="5"/>
      <rect x="170" y="82" width="110" height="42" fill="#d8c59d" transform="rotate(-4 225 103)"/>
      <path d="M190 94 L260 91 M190 106 L260 103" stroke="#6f552f" stroke-width="2"/>
      <path d="M0 156 C170 146 330 158 500 152 C700 144 820 158 960 148 L960 180 L0 180Z" fill="#0d0906"/>`;
  }
  return `<div class="case-visual"><svg viewBox="0 0 960 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${scene}</svg></div>`;
}

function locArt(L: number): string {
  const scenes = [
    '<path d="M8 46 L32 24 L56 46 M12 46 L52 46 M18 46 L18 56 M46 46 L46 56" stroke="currentColor" stroke-width="2.5" fill="none"/><circle cx="32" cy="20" r="6" stroke="currentColor" stroke-width="2"/><path d="M20 34 L44 34" stroke="currentColor" stroke-width="2"/>',
    '<rect x="14" y="26" width="36" height="24" stroke="currentColor" stroke-width="2.5" fill="none"/><path d="M10 26 L32 12 L54 26 M22 36 L42 36 M22 42 L42 42" stroke="currentColor" stroke-width="2"/>',
    '<path d="M12 54 L12 28 L24 18 L36 28 L36 54 M28 54 L28 36 L44 36 L44 54 M8 54 L56 54" stroke="currentColor" stroke-width="2.5" fill="none"/>',
    '<rect x="10" y="22" width="44" height="28" stroke="currentColor" stroke-width="2.5" fill="none"/><path d="M10 34 L54 34 M18 22 L18 50 M46 22 L46 50 M22 44 L42 44" stroke="currentColor" stroke-width="2"/>',
    '<rect x="14" y="14" width="36" height="40" stroke="currentColor" stroke-width="2.5" fill="none"/><path d="M14 28 L50 28 M14 40 L50 40 M26 14 L26 54 M38 14 L38 54" stroke="currentColor" stroke-width="2"/>',
  ];
  return `<svg class="place-icon" viewBox="0 0 64 64" aria-hidden="true"><g opacity=".85">${scenes[L % scenes.length]}</g></svg>`;
}

function menuTown(): string {
  return `<img class="menu-town-img" src="assets/art3d/menu-town.png" alt="" draggable="false" decoding="async">`;
}

function menuTownSvg(): string {
  return `<svg viewBox="0 0 1200 260" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <path d="M0 190 L120 178 L120 150 L170 150 L190 128 L230 150 L290 150 L310 112 L350 86 L390 112 L410 150 L520 150 L540 176 L610 176 L610 130 L650 130 L670 108 L710 130 L760 130 L760 164 L880 164 L880 142 L930 142 L950 120 L990 142 L1060 142 L1060 172 L1200 184 L1200 260 L0 260Z" fill="#17120d"/>
    <path d="M0 208 C200 192 360 210 560 198 C780 184 980 206 1200 194 L1200 260 L0 260Z" fill="#0e0a07"/>
    <path d="M312 112 L350 84 L388 112 M650 130 L670 108 L710 130" stroke="#6f552f" stroke-width="2" fill="none"/>
    <path d="M488 176 L488 156 L508 144 L528 156 L528 176Z" fill="#1f1710" stroke="#6f552f"/>
    <path d="M780 184 L780 160 L802 148 L824 160 L824 184Z" fill="#1f1710" stroke="#6f552f"/>
    <path d="M540 184 C590 198 650 192 700 204" stroke="#a3332a" stroke-width="1.5" opacity=".25" fill="none"/>
  </svg>`;
}

function timeMeter(): string {
  const pct = Math.max(0, Math.min(100, Math.round((game.timeLeft / (game.totalDays * 10)) * 100)));
  return `<div class="time-meter" aria-hidden="true"><i style="width:${pct}%"></i></div>`;
}

function evidenceDefs(c: V2Case): EvidenceDef[] {
  const id = CASE_SCRIPTS[c.id]?.id ?? '';
  // 换人后，证物名称/说明里提到的旧人物姓名也随本案的 castAliases 一起替换。
  return (CASE_EVIDENCE[id] ?? []).map((d) => ({ ...d, name: castify(c, d.name), desc: castify(c, d.desc) }));
}

/**
 * 每案物证线索在开局时随机分配：每件物证落在哪个地点、由“随便看看”（不花时间）
 * 还是“盘查”（1 小时）找到，都是本局随机；并且保证两种方式都至少各有两条线索。
 * 分配会写进案件存档，读档后不变。
 */
function ensureEvidencePlace(c: V2Case): void {
  const defs = CASE_EVIDENCE[CASE_SCRIPTS[c.id]?.id ?? ''] ?? [];
  if (!defs.length) { c.evidencePlace = c.evidencePlace ?? {}; return; }
  if (c.evidencePlace && defs.every((d) => c.evidencePlace![d.id])) return;
  const n = defs.length;
  const lookCount = n >= 4 ? 2 + Math.floor(Math.random() * (n - 3)) : Math.max(1, n - 1);
  const modes: Array<'look' | 'survey'> = Array.from({ length: n }, (_, i) => (i < lookCount ? 'look' : 'survey'));
  for (let i = modes.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [modes[i], modes[j]] = [modes[j]!, modes[i]!]; }
  const order = [...defs];
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j]!, order[i]!]; }
  const locBag: number[] = [];
  while (locBag.length < n) {
    const batch = [0, 1, 2, 3, 4];
    for (let i = batch.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [batch[i], batch[j]] = [batch[j]!, batch[i]!]; }
    locBag.push(...batch);
  }
  const place: Record<string, { loc: number; mode: 'look' | 'survey' }> = {};
  order.forEach((d, i) => { place[d.id] = { loc: locBag[i]!, mode: modes[i]! }; });
  c.evidencePlace = place;
}

function evidenceAtPlace(c: V2Case, L: number): EvidenceDef[] {
  return evidenceDefs(c).filter((d) => c.evidencePlace?.[d.id]?.loc === L && c.evidence.includes(d.id));
}

/**
 * 物证只能由本局分配到该地点的探索方式取得：看门窗和地面（free）或盘查（1h）。
 * 盘查失败（没有查到可核对的人）不等于白查：该地点若分到盘查线索，仍会找到物证并在盘查页显示。
 * 询问只得到口供/行踪，不直接给物证。
 */
function syncEvidence(c: V2Case): EvidenceDef[] {
  ensureEvidencePlace(c);
  const added: EvidenceDef[] = [];
  for (const def of evidenceDefs(c)) {
    const p = c.evidencePlace?.[def.id];
    if (!p) continue;
    const got = p.mode === 'look' ? c.looked.includes(p.loc) : c.session.traces[p.loc] !== undefined;
    if (got && !c.evidence.includes(def.id)) {
      c.evidence.push(def.id);
      added.push(def);
    }
  }
  return added;
}


const ACH = [
  { id: 'first', title: '第一份判决', desc: '写下第一份判决。', hidden: false },
  { id: 'right', title: '站得住', desc: '至少一份判决判对。', hidden: false },
  { id: 'wrong', title: '写错的名字', desc: '至少一次错告。', hidden: false },
  { id: 'suspend', title: '存疑', desc: '用存疑结掉一案。', hidden: false },
  { id: 'bury', title: '柜子第三层', desc: '压下至少一案。', hidden: false },
  { id: 'two', title: '两本卷宗', desc: '结掉两案。', hidden: false },
  { id: 'all', title: '六日之内', desc: '六案全结。', hidden: false },
  { id: 'archive', title: '卷宗归档', desc: '判完一案，把卷宗归档。', hidden: false },
  { id: 'clue', title: '纸条', desc: '接受一条意外线索。', hidden: false },
  { id: 'lore', title: '旧事', desc: '读过三页小镇旧事。', hidden: true },
  { id: 'death', title: '没能走出', desc: '死在小镇。', hidden: true },
  { id: 'loop2', title: '眼熟', desc: '开始二周目。', hidden: true },
  { id: 'order', title: '铁面', desc: '六案全对。', hidden: true },
  { id: 'truth', title: '石场线', desc: '把六案连成一条线。', hidden: true },
  { id: 'lastpage', title: '最后一页', desc: '写下最后一页判决。', hidden: false },
  { id: 'witness', title: '替人说话', desc: '在第四案听了街坊的说法。', hidden: false },
  { id: 'missing', title: '不见的人', desc: '看见第五天消失的那个人。', hidden: true },
  { id: 'finish', title: '交卷', desc: '走到任期结束，交出卷宗。', hidden: false },
];

/** 试玩版只展示本版可达成的成就，并把“六日/六案”文案换成“两日/两案”。 */
function visibleAch(): typeof ACH {
  const hiddenInDemo = new Set(['truth', 'lastpage', 'witness', 'missing']);
  return ACH.filter((a) => !(DEMO && hiddenInDemo.has(a.id))).map((a) => {
    if (!DEMO) return a;
    if (a.id === 'all') return { ...a, title: '两日之内', desc: '两案全结。' };
    if (a.id === 'order') return { ...a, title: '铁面', desc: '两案全对。' };
    return a;
  });
}

function achievementIds(): Set<string> {
  return new Set([...(record?.achievements ?? []), ...game.achievements]);
}

function achievedCount(): number {
  const ids = achievementIds();
  return visibleAch().filter((a) => ids.has(a.id)).length;
}

/** 把当前这局新解锁的成就、结局写回长期记录，供成就面板、封面计数与结局统计共用同一份数据。 */
function syncRecordMeta(): void {
  const base = record ?? { loop: game.loop, endings: [], achievements: [], lastRun: null };
  const achievements = [...new Set([...(base.achievements ?? []), ...game.achievements])];
  const endings = [...new Set([...(base.endings ?? []), ...(game.ending ? [game.ending] : [])])];
  record = { ...base, loop: Math.max(base.loop ?? 1, game.loop), achievements, endings };
  persistRecord();
}

function quoteText(s: string): string {
  const t = s.trim();
  return t.startsWith('“') ? t : `“${t}”`;
}

function mark(text: string): string {
  let out = esc(text);
  const terms = [...TOWN.map((p) => p.name), ...LOCS].sort((a, b) => b.length - a.length);
  for (const term of terms) {
    const safe = esc(term);
    out = out.split(safe).join(`<em class="key">${safe}</em>`);
  }
  out = out.replace(/\d+/g, (m) => `<em class="key">${m}</em>`);
  return out;
}

const GLOSSARY: Record<string, string> = {
  '乌头碱': '从乌头草里提取的毒。少量入药，过量会口舌发麻、心跳紊乱。',
  '石场': '城关镇北面的采石场。十二年前塌方，死了七个人。',
  '供销社': '计划经济时的乡镇商店，卖日用品，也收农副产品。',
  '粮站': '征购、保管公粮的地方，秋后最忙。',
  '代课教师': '没有正式编制、临时顶课的乡村教师。',
  '顶职': '父母退休或死亡后，由子女顶替其工作名额。',
  '审计': '上级来查账目和票据。账对不上，轻则停职、退赔，重则按贪污移送法院；供销社的会计最怕这个。',
  '追责': '追究责任：停职、退赔、开除，重的送法院。',
  '退赔': '把贪占或短少的钱物退出来赔上；退不出，处分会更重。',
  '停职': '先停止工作、交出账目和钥匙，等查清再处理。',
  '挂号单': '医院看病的挂号凭据，写有姓名、科室和日期。',
  '借条': '借钱时写的字据，写清金额、日期和借款人。',
  '病死证明': '医生开的死亡原因证明，家属凭它办丧葬和户口。',
  '胶片': '电影放映用的胶片，也能拍下现场。',
  '救济粮': '灾年或青黄不接时，按人头发放的粮食。',
  '夹层': '柜子、墙或衣衬里藏东西的暗层。',
  '介绍信': '单位开的证明信，用来接洽工作或查档。',
  '自首': '犯罪嫌疑人主动到案，承认自己犯罪。',
  '证伪': '用证据证明某个说法不成立。',
  '盘查': '实地查看地点、物件和痕迹。',
  '现场勘查': '对案发地点做记录、取样和拍照。',
  '信用社': '乡镇的信用合作社，办理存款、贷款和汇款。',
  '公粮': '农民按任务卖给国家的粮食。',
  '地区法院': '管辖几个县的中级法院。',
  '户口页': '户口簿里登记个人姓名、年龄、亲属关系的一页。',
  '先进': '单位评的先进个人或集体。',
  '放映员': '在公社或镇上放电影的人，掌管机器和胶片。',
};

function annotate(text: string): string {
  let out = mark(text);
  const found: string[] = [];
  const terms = Object.keys(GLOSSARY).sort((a, b) => b.length - a.length);
  for (const term of terms) {
    const token = `\u0000${found.length}\u0000`;
    if (!out.includes(term)) continue;
    out = out.split(term).join(token);
    found.push(term);
  }
  return out.replace(/\u0000(\d+)\u0000/g, (_, n) => {
    const term = found[Number(n)]!;
    return `<span class="term" tabindex="0" data-tip="${esc(GLOSSARY[term]!)}" aria-label="${esc(GLOSSARY[term]!)}">${term}</span>`;
  });
}

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
}

function avatar(p: ReturnType<typeof person>): string {
  return `<span class="avatar" style="--c:${p.color}"><span class="avatar-face">${esc(p.name[0])}</span><span class="avatar-role">${esc(p.role.slice(0, 2))}</span></span>`;
}

function threadBar(): string {
  const items = Object.entries(THREADS).map(([id, t]) => {
    const n = Number(id);
    const got = game.threads.includes(n);
    return `<span class="thread-item ${got ? 'got' : ''}" ${got ? `title="${esc(t.line)}"` : ''}>${got ? esc(t.label) : '——'}</span>`;
  }).join('');
  return `<div class="thread-bar"><span class="thread-label">石场线 ${game.threads.length} / ${game.cases.length}</span>${items}</div>`;
}

function remainingText(left: number): string {
  if (game.isDemo) return durationText(left);
  const days = Math.floor(left / 10);
  const rest = Math.round((left - days * 10) * 10) / 10;
  if (days > 0) return rest > 0 ? `${days} 天 ${durationText(rest)}` : `${days} 天`;
  return durationText(rest);
}

function timeBar(): string {
  const left = game.timeLeft;
  const remain = remainingText(left);
  const c = game.current;
  const lastCase = c.id === game.cases.length - 1;
  const lastDemoCase = game.isDemo && lastCase;
  const deadline = c.status === 'active'
    ? c.reopened
      ? '<small class="case-deadline reopened">重新开启 · 不再限时；继续查案照常花时间</small>'
      : `<small class="case-deadline">${lastDemoCase ? `试玩截止：第 ${game.totalDays} 天 18:00` : lastCase ? `交卷截止：第 ${game.totalDays} 天 18:00` : `本案限时：第 ${c.startDay + 1} 天 08:00`}</small>`
    : '';
  return `<div class="clock"><strong>第 ${game.day} 天</strong><span>${clockText(game.slot)}</span><small>${game.isDemo ? '距试玩结束' : '距交卷'} ${remain}</small>${deadline}${timeMeter()}</div>`;
}

function menu(): void {
  screen = 'menu';
  hideFieldLayer();
  document.body.classList.remove('drawer-open');
  document.body.classList.remove('modal-open');
  document.documentElement.classList.remove('modal-open');
  const hasRun = record?.lastRun;
  const hasProgress = Boolean(record?.run);
  app.innerHTML = `
    <div class="grain"></div>
    <div class="menu-art">${menuTown()}</div>
    <main class="menu-page page-enter">
      <div class="seal-big">卷</div>
      <p class="eyebrow">一九七六 · 城关镇 · 人民法院</p>
      <h1 class="game-title">证词</h1>
      <p class="game-en">TESTIMONY OF A TOWN</p>
      ${DEMO ? '<p class="demo-chip">试玩版 · 前两天 · 前两案</p>' : ''}
      <p class="menu-lede">${DEMO ? '你只有两天。<br>试玩结束，卷宗要交上去，名字要留在纸上。' : '你只有六天。<br>六天之后，卷宗要交上去，名字要留在纸上。'}</p>
      <div class="menu-actions">
        ${hasProgress ? '<button class="btn btn-seal" data-act="continue">继续上次</button>' : ''}
        <button class="btn ${hasProgress ? 'btn-paper' : 'btn-seal'}" data-act="new">${hasRun || hasProgress ? '重新开始' : '开始调查'}</button>
        ${hasRun ? `<button class="btn btn-ink" data-act="ng">${DEMO ? '再玩一次' : '二周目'}</button>` : ''}
        <button class="btn btn-paper" data-act="ach">成就</button>
        <button class="btn btn-paper" data-act="archive-index">归档卷宗</button>
        <button class="btn btn-paper" data-act="town">人物支线</button>
        <button class="btn btn-paper" data-act="help">怎么玩</button>
        <button class="btn btn-paper" data-act="settings">设置</button>
        <button class="btn btn-paper" data-act="saves">存档管理</button>
        <button class="btn btn-paper" data-act="music">${musicOn ? '音乐：开' : '音乐：关'}</button>
      </div>
      <p class="menu-foot">${DEMO ? '试玩两天 · 完整版共六日' : '任期六天 · 交卷日期在即'}</p>
      ${record?.lastRun ? `<p class="menu-foot small">上次结算：${esc((() => { const e = (record.lastRun as { ending?: string }).ending; return e === 'demo' ? '试玩结束' : (e ?? '未记录'); })())} · 成就 ${achievedCount()} / ${visibleAch().length}</p>` : ''}
      <p class="menu-foot small music-credit">音乐：Yottabyte1024 / The Cynic Project / Tsorthan Grove（CC BY-SA 3.0 / CC0）</p>
      <p class="menu-foot small">3D 场景：Poly Haven（CC0） · 备用矢量：rejon《Guangzhou Houses》（Public Domain）</p>
    </main>`;
  if (musicOn) musicTrack('menu');
}

function board(): void {
  screen = 'board';
  hideFieldLayer();
  document.body.classList.remove('drawer-open');
  document.body.classList.remove('modal-open');
  document.documentElement.classList.remove('modal-open');
  const cases = game.cases.map((c) => {
    const badge = c.status === 'solved' ? '已结' : c.status === 'archived' ? '归档' : c.startDay > game.day ? '未发生' : c.startDay === game.day ? '新案' : '进行中';
    const extra = c.extraLeads.length ? `<span class="new-clue">新线索 ${c.extraLeads.length}</span>` : '';
    return `<article class="case-card ${c.status}" data-act="open" data-id="${c.id}">
      <div class="folder-tab">${esc(c.chapter)}</div>
      <h3>${esc(c.title)}</h3>
      <p>${esc(c.picked.lesson?.title ?? '')}</p>
      <div class="case-meta"><span>${badge}</span><span>${c.timeSpent} 小时</span>${extra}</div>
      <div class="case-card-actions">
        <button class="btn btn-ink btn-sm" data-act="open" data-id="${c.id}">打开</button>
        ${c.status === 'active' ? `<button class="btn btn-paper btn-sm" data-act="archive" data-id="${c.id}">归档</button>` : ''}
        ${c.status === 'archived' ? `<button class="btn btn-paper btn-sm" data-act="reopen" data-id="${c.id}">重开</button>` : ''}
      </div>
    </article>`;
  }).join('');
  app.innerHTML = `
    <div class="grain"></div>
    <main class="board-page page-enter">
      <header class="board-head">
        <button class="btn btn-paper btn-sm" data-act="menu">封面</button>
        <div><p class="eyebrow">城关镇 · 人民法院</p><h1>${game.isDemo ? '两日' : '六日'}</h1></div>
        <div class="board-actions"><button class="btn btn-paper btn-sm" data-act="town">人物支线</button><button class="btn btn-paper btn-sm" data-act="wait">等到明天</button><button class="btn btn-seal btn-sm" data-act="submit">上交卷宗</button></div>
      </header>
      ${timeBar()}
      ${game.day >= 5 && game.missing ? `<div class="missing-banner">镇口封了一户门：${esc(game.missing.name)}不见了。有人说他走了，也有人说他被人接走了。</div>` : ''}
      <section class="calendar">
        ${Array.from({length: game.totalDays}, (_, i) => i + 1).map((d)=>`<div class="day-col ${d===game.day?'today':''}"><h4>第 ${d} 天</h4><div class="day-pips">${Array.from({length:10},(_,i)=>`<i class="${d<game.day||(d===game.day&&i<game.slot)?'used':''}"></i>`).join('')}</div><p>${d===1?'接案':d===game.totalDays?'期限':'新案'}</p></div>`).join('')}
      </section>
      <div class="case-grid">${cases}</div>
      <p class="board-note">${game.tutorial ? '第一天：先打开案子，点一个人，再点一个地点。' : '新案会自己出现；旧案可以归档，归档后会有新线索。'}</p>
      <div class="board-log">${game.log.slice(-5).map((l)=>`<p>${esc(l)}</p>`).join('')}</div>
    </main>`;
}

function setDrawer(open: boolean): void {
  drawerOpen = open;
  const drawerEl = document.querySelector<HTMLElement>('.action-drawer');
  const backEl = document.querySelector<HTMLElement>('.drawer-backdrop');
  const toggles = document.querySelectorAll<HTMLElement>('[data-act="drawer-toggle"]');
  if (drawerEl) {
    if (open) drawerEl.classList.remove('closing');
    else {
      drawerEl.classList.add('closing');
      window.setTimeout(() => drawerEl.classList.remove('closing'), 950);
    }
    drawerEl.classList.toggle('open', open);
    drawerEl.toggleAttribute('inert', !open);
  }
  if (backEl) backEl.classList.toggle('show', open);
  toggles.forEach((t) => { t.textContent = open ? (postMode ? '收起人物' : '收起调查') : (postMode ? '人物 · 对话' : '调查 · 人 / 地方'); });
  document.body.classList.toggle('drawer-open', open);
  if (game.tutorial && open) game.tutorialStep = Math.max(1, game.tutorialStep);
  const banner = document.querySelector<HTMLElement>('.tutorial');
  if (banner && game.tutorial) {
    banner.textContent = open
      ? game.tutorialStep === 1
        ? '点第一个人，问他那晚在哪。'
        : game.tutorialStep === 2
          ? '点一个地点，查物证。'
          : game.tutorialStep === 3
            ? '有红章之后，写判决书。'
            : '先读卷宗。要问人、查地方，点右上「调查」。'
      : '先读卷宗。要问人、查地方，点右上「调查」。';
  }
}

function casePage(): void {
  screen = 'case';
  hideFieldLayer();
  document.body.classList.remove('modal-open');
  document.documentElement.classList.remove('modal-open');
  if (checkDeadline()) return;
  if (musicOn) musicTrack(game.day >= 4 ? 'night' : 'case');
  const c = game.current;
  syncEvidence(c);
  const s = c.session;
  const script = CASE_SCRIPTS[c.id]!;
  const cast = c.cast.map((_, p) => person(c, p));
  const people = Array.from({ length: 5 }, (_, p) => {
    if (postMode && game.convicted.includes(c.cast[p]!)) return '';
    const prof = cast[p]!;
    const claim = s.claims[p];
    const ref = s.refutation(p);
    const refuted = ref !== null;
    const asked = claim !== null;
    const spoken = c.spoken.includes(p);
    const knowledge = c.knowledge[p];
    const postTalked = postMode && (postTurns[`p:${p}`]?.length ?? 0) > 0;
    const postAnswers = postMode ? (postTurns[`p:${p}`] ?? []) : [];
    const preLine = asked ? `“${esc(LOCS[claim!])}。”` : knowledge ? '判案前你听他说过。' : spoken ? '判案前他开过口。' : '判决之后，他还没开口。';
    const preInfo = knowledge
      ? `<p class="person-history-line"><span class="ph-label">${knowledge.kind === 'talk' ? '判案前' : `判案前 · 听${esc(knowledge.by)}说的`}</span>${annotate(quoteText(knowledge.text))}</p>`
      : asked
        ? `<p class="person-history-line"><span class="ph-label">判案前</span>“${esc(LOCS[claim!])}。”</p>`
        : spoken
          ? '<p class="person-history-line"><span class="ph-label">判案前</span>他开过口，但没细说。</p>'
          : '';
    const postInfo = postAnswers.map((t) => `<p class="person-history-line"><span class="ph-label">判案后</span>${annotate(t.a)}</p>`).join('');
    const postMotive = postMode
      ? `<div class="person-history">${preInfo}${postInfo}${!preInfo && !postInfo ? '点开他，问一句。' : ''}</div>`
      : knowledge
        ? `<span>${knowledge.kind === 'talk' ? '' : `听${esc(knowledge.by)}说的`}</span>${annotate(quoteText(knowledge.text))}`
        : '你还没听谁提起过他。';
    const tut = game.tutorial && game.tutorialStep <= 1 && p === 0 ? ' tut' : '';
    return `<article class="person-card${refuted ? ' refuted' : ''}${asked ? ' asked' : ''}${tut}" data-act="${postMode ? 'post-talk' : 'talk'}" data-p="${p}">
      <div class="person-head">${avatar(prof)}<div><h3>${esc(prof.name)}</h3><p>${esc(prof.role)}</p></div>${refuted ? '<span class="stamp">证伪</span>' : ''}</div>
      <p class="person-line">${postMode ? (postTalked ? '判决之后，他说过了。' : '判决之后，他还没开口。') : asked ? `“${esc(LOCS[claim!])}。”` : spoken ? '他开过口，但没说他那晚在哪。' : '还没有开口。'}</p>
      <p class="person-motive">${postMotive}</p>
${!postMode && asked ? `<p class="person-claim">${refuted ? (ref!.kind === 'elsewhere' ? `${esc(LOCS[ref!.loc])}的盘查名单里有${esc(prof.name)}。` : `${esc(LOCS[claim!])}的盘查名单里没有${esc(prof.name)}。`) : '说法还没有和盘查名单对上。'}</p>` : ''}
    </article>`;
  }).join('');
  const places = LOCS.map((loc, L) => {
    const tr = s.traces[L];
    const names = tr && tr.length ? tr.map((p) => personName(c, p)).join('、') : '';
    const state = tr === undefined ? '未查' : tr === null ? '没查到人 · 可看/盘查物证' : names ? `盘查名单：${names}` : '盘查名单是空的';
    const tut = game.tutorial && game.tutorialStep === 2 && L === 0 ? ' tut' : '';
    return `<article class="place-card${tut}" data-act="place" data-l="${L}">
      <div class="place-head">${locArt(L)}<h3>${esc(loc)}</h3><span>${L === c.picked.c.scene ? '发现地' : ''}</span></div>
      <p class="place-state">${esc(state)}</p>
      <button class="btn btn-paper btn-sm" data-act="place" data-l="${L}">${tr === undefined ? '查看 / 盘查 · 1 小时' : '查看记录'}</button>
    </article>`;
  }).join('');
  const leads = game.leads(c).map((l) => `<div class="lead"><span>${esc(l.source)}</span><p>${annotate(castify(c, l.text))}</p></div>`).join('');
  const evDefs = evidenceDefs(c);
  const evGot = evDefs.filter((d) => c.evidence.includes(d.id));
  const askedCount = s.claims.filter((x) => x !== null).length;
  const surveyedCount = s.traces.filter((x) => x !== undefined).length;
  const method = CASE_METHODS[script.id] ?? '';
  // 已判刑的人不应再出现在当前案页的日志里（旧案里提到他的名字也过滤掉）。
  const footLogs = game.log.filter((l) => !game.convicted.some((i) => l.includes(TOWN[i]!.name)));
  const brief = CASE_BRIEFS[script.id]!;
  const briefSection = (title: string, lines: string[]): string =>
    `<section class="brief-section"><h3>${title}</h3>${lines.map((x) => `<p>${annotate(castify(c, x))}</p>`).join('')}</section>`;
  const briefHtml = `${briefSection('案发之前', brief.before)}${briefSection('案发当时', brief.during)}${briefSection('案发之后', brief.after)}`;
  const castCards = cast.map((p, idx) => {
    if (postMode && game.convicted.includes(c.cast[idx]!)) return '';
    const knowledge = c.knowledge[idx];
    return `<article class="cast-card">
    <div class="cast-head">${avatar(p)}<div><h3>${esc(p.name)}</h3><p>${esc(p.role)} · ${p.age} 岁</p></div></div>
    <p class="cast-bio">${annotate(p.bio ?? '')}</p>
    ${knowledge ? `<p class="cast-testimony"><span class="testimony-label">${knowledge.kind === 'talk' ? '' : `听${esc(knowledge.by)}说的`}</span>${annotate(quoteText(knowledge.text))}</p>` : ''}
  </article>`;
  }).join('');
  const locals = game.bystanders(c).map((b) => {
    const preTurns = postMode ? (c.bystanderDialogue[b.id] ?? []) : [];
    const turns = postMode ? (postTurns[`b:${b.id}`] ?? []) : [];
    return `<article class="bystander-card" data-act="${postMode ? 'post-talk-side' : 'bystander'}" data-b="${b.id}">
    ${avatar(b)}<div><h3>${esc(b.name)}</h3><p>${esc(b.role)}</p>${postMode ? `<div class="bystander-history">${preTurns.map((t) => `<p><span>判案前</span>${annotate(t.a)}</p>`).join('')}${turns.map((t) => `<p><span>判案后</span>${annotate(t.a)}</p>`).join('')}${!preTurns.length && !turns.length ? '还没聊过。' : ''}</div>` : ''}</div>
  </article>`;
  }).join('');
  const advocate = c.id === 3 ? game.advocateFor(c) : null;
  const advocateBlock = advocate ? `<aside class="advocate-card"><span class="advocate-mark">街坊</span><p>${esc(advocate.who.name)}替${esc(advocate.target.name)}说话：“那几天他不对劲，可他不是会杀人的人。”</p><button class="btn btn-paper btn-sm" data-act="advocate">听他说 · 1 小时</button></aside>` : '';
  const missingBlock = c.id === 4 && game.missing ? `<aside class="missing-card"><span class="advocate-mark">不见</span><p>镇口有一户人家封了门。<b>${esc(game.missing.name)}</b>不在了。就是那个在第四案替人说话的人。</p></aside>` : '';
  const tutText = game.tutorial
    ? !drawerOpen
      ? '先读卷宗。要问人、查地方，点「调查」。'
      : game.tutorialStep <= 1
        ? '点第一个人，问他那晚在哪。'
        : game.tutorialStep === 2
          ? '点一个地点，查物证。'
          : game.tutorialStep === 3
            ? '有红章之后，写判决书。'
            : ''
    : '';
  app.innerHTML = `
    <div class="grain"></div>
    <main class="case-page page-enter ${reviewMode ? 'case-review' : ''}">
      <header class="case-top">
        <button class="btn btn-paper btn-sm" data-act="${reviewMode || postMode ? 'archive-return' : 'menu'}">${reviewMode || postMode ? '← 归档' : '← 封面'}</button>
        <div><p class="eyebrow">${esc(c.chapter)}</p><h1>${esc(c.title)}</h1></div>
        <div class="case-top-right">${timeBar()}${reviewMode ? '<span class="review-label">归档回看</span>' : postMode ? `<button class="btn btn-seal btn-sm" data-act="drawer-toggle">${drawerOpen ? '收起人物' : '人物 · 对话'}</button><span class="review-label">判决之后</span>` : `<button class="btn btn-seal btn-sm" data-act="drawer-toggle">${drawerOpen ? '收起调查' : '调查 · 人 / 地方'}</button><button class="btn btn-ink btn-sm" data-act="verdict">写判决书</button>${FIELD_UI ? '<button class="btn btn-paper btn-sm" data-act="field-return">3D 现场</button>' : ''}`}</div>
      </header>
      ${caseArt(script.id)}
      ${tutText ? `<div class="tutorial">${esc(tutText)}</div>` : ''}
      <article class="case-main dossier-wide ${reviewMode ? 'case-review' : ''} ${postMode ? 'case-post' : ''}">
        <div class="case-cover-row"><span class="chapter-eyebrow">${esc(script.chapter)}</span><button class="btn btn-paper btn-sm cover-btn" data-act="intro">卷宗封面 / 背景</button></div>
        <h1 class="story-title">${esc(script.title)}</h1>
        <p class="victim">${esc(s.meta.victim)}</p>
        <dl class="facts"><dt>验尸</dt><dd>${annotate(s.meta.cause)}</dd><dt>死亡时刻</dt><dd>${esc(SLOTS[c.picked.c.t])}</dd><dt>发现地</dt><dd>${annotate(LOCS[c.picked.c.scene])}</dd><dt>案卷</dt><dd>${esc(game.timeLabel())} · 已用 ${c.timeSpent} 小时</dd></dl>
        <div class="case-brief">${briefHtml}</div>
        <h3 class="sec-title">人物生平</h3>
        <div class="cast-grid">${castCards}</div>
        ${advocateBlock}${missingBlock}
        <h3 class="sec-title">线索</h3>
        <div class="leads">${leads}</div>
        <h3 class="sec-title">物证</h3>
        <p class="method-line">本案破法：${esc(method)}</p>
        ${evGot.length ? `<div class="evidence-grid">${evGot.map((d) => `<article class="evidence-card"><div class="evidence-head"><b>${esc(d.name)}</b></div><p>${annotate(d.desc)}</p></article>`).join('')}</div>` : '<p class="evidence-empty">还没有取得物证。看门窗和地面、盘查现场时留意物证线索（每案随机分布）。</p>'}
        <footer class="case-foot"><span>${footLogs.slice(-4).map(esc).join(' · ')}</span>${reviewMode || postMode ? '' : '<div class="foot-actions"><button class="btn btn-paper btn-sm" data-act="wait">等到明天</button></div>'}</footer>
      </article>
    </main>
    <div class="drawer-backdrop ${drawerOpen ? 'show' : ''}" data-act="drawer-close"></div>
      <aside class="action-drawer ${drawerOpen ? 'open' : ''}" ${drawerOpen ? '' : 'inert'}>
        <header class="drawer-head"><div><p class="eyebrow">${postMode ? '判决之后' : '调查'}</p><h2>${postMode ? '人物' : '人 / 地方'}</h2></div><button class="modal-x" data-act="drawer-close">关闭</button></header>
        <p class="drawer-hint">${postMode ? '点一个人，听听判决之后他怎么说。每问一次花 1 小时。' : '问人花 1 小时，盘查花 1 小时；“看门窗和地面”每处免费一次。物证线索随机分布在“看”和“盘查”里；追问、对质不花。'}</p>
        ${postMode ? '' : `<div class="drawer-progress"><span>已问 <b>${askedCount}</b> / 5</span><span>已查 <b>${surveyedCount}</b> / 5</span><span>物证 <b>${evGot.length}</b> 件</span></div>`}
        ${postMode ? `<h3 class="drawer-sec">人</h3>${people}<h3 class="drawer-sec">镇上的人</h3>${locals}` : `<h3 class="drawer-sec">人</h3>${people}<h3 class="drawer-sec">地方</h3>${places}<h3 class="drawer-sec">镇上的人</h3><p class="drawer-hint">他们不是案子里的人；问问街上的风声，也要花时间。</p>${locals}`}
        <footer class="drawer-foot">${postMode ? '' : '<button class="btn btn-seal btn-sm" data-act="verdict">写判决书</button><button class="btn btn-paper btn-sm" data-act="wait">等到明天</button>'}</footer>
      </aside>
    ${reviewMode ? '' : postMode
      ? `<div class="mobile-dock single"><button class="btn btn-seal" data-act="drawer-toggle">${drawerOpen ? '收起人物' : '人物 · 对话'}</button></div>`
      : `<div class="mobile-dock"><button class="btn btn-seal" data-act="drawer-toggle">${drawerOpen ? '收起调查' : '调查 · 人 / 地方'}</button><button class="btn btn-ink" data-act="verdict">写判决书</button></div>`}`;
  document.body.classList.toggle('drawer-open', drawerOpen);
  saveProgress();
  if (modalWasOpen && !modal) { modalWasOpen = false; window.scrollTo(0, modalScrollY); }
}

function snapshotRun(): unknown {
  // session.traces 里 undefined = 未盘查、null = 已盘查但没人；JSON 会把二者都写成 null。
  // 存档时把“未盘查”编码成 -1，恢复时再还原，免得读档后所有地方都像已经查过。
  const cases = game.cases.map((c) => ({
    ...c,
    session: { ...c.session, traces: c.session.traces.map((t) => (t === undefined ? -1 : t)) },
  }));
  return {
    game: {
      ...game,
      cases,
      achievements: [...game.achievements],
      seenLore: [...game.seenLore],
    },
    screen,
    postMode,
    postAsked,
    postTurns,
    deduction,
    archiveEp,
    archiveVerdict,
    archiveWalkNote,
  };
}

function persistRecord(): void {
  if (!record || testMode) return;
  if (window.v2Record) void window.v2Record.save(record as unknown as Parameters<NonNullable<typeof window.v2Record>['save']>[0]).catch(() => {});
  else {
    try { localStorage.setItem('testimony.v2.record', JSON.stringify(record)); } catch { /* ignore */ }
  }
}

function saveProgress(): void {
  if (!game || game.over) return;
  if (screen !== 'case' && screen !== 'archive' && screen !== 'field') return;
  const base = record ?? {
    loop: game.loop,
    endings: [],
    achievements: [...game.achievements],
    lastRun: null,
  };
  const next = {
    ...base,
    loop: game.loop,
    achievements: [...new Set([...(base.achievements ?? []), ...game.achievements])],
    endings: [...new Set([...(base.endings ?? []), ...(game.ending ? [game.ending] : [])])],
    run: snapshotRun(),
  };
  record = next;
  // 测试模式不落盘，但内存里的成就/操作记录也要与当前局同步，面板与结局统计才一致。
  if (testMode) return;
  if (window.v2Record) void window.v2Record.save(next as Parameters<NonNullable<typeof window.v2Record>['save']>[0]).catch(() => {});
  else {
    try { localStorage.setItem('testimony.v2.record', JSON.stringify(next)); } catch { /* ignore */ }
  }
}

/**
 * Hard save before the page/app/process may disappear.
 * Android triggers this from onPause/onBackPressed; Electron gets a synchronous
 * IPC write via v2Record.saveSync; browser tabs also save on pagehide.
 */
function forceSaveProgress(): void {
  if (testMode || !game || game.over) return;
  if (screen !== 'case' && screen !== 'archive' && screen !== 'field') return;
  const base = record ?? {
    loop: game.loop,
    endings: [],
    achievements: [...game.achievements],
    lastRun: null,
  };
  const next = {
    ...base,
    loop: game.loop,
    achievements: [...new Set([...(base.achievements ?? []), ...game.achievements])],
    run: snapshotRun(),
  };
  record = next;
  const bridge = window.v2Record as (NonNullable<typeof window.v2Record> & { saveSync?: (r: unknown) => { ok: boolean; error?: string } }) | undefined;
  if (bridge?.saveSync) {
    try { bridge.saveSync(next); } catch { /* best effort */ }
  } else if (bridge) {
    void bridge.save(next as Parameters<NonNullable<typeof window.v2Record>['save']>[0]).catch(() => {});
  }
  try { localStorage.setItem('testimony.v2.record', JSON.stringify(next)); } catch { /* ignore */ }
}

function setAppBackground(hidden: boolean): void {
  appInBackground = hidden;
  if (hidden) {
    if (music && !music.paused) music.pause();
  } else if (musicOn && music) {
    music.play().catch(() => {});
  }
}

window.__v2SaveNow = forceSaveProgress;
window.__v2AppBackground = setAppBackground;
window.__v2HandleBack = (): boolean => {
  if (modal) { modal = null; render(); return true; }
  if (screen === 'field' && fieldWin.TestimonyField?.back()) return true;
  if (drawerOpen) { setDrawer(false); return true; }
  return false;
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    setAppBackground(true);
    forceSaveProgress();
  } else {
    setAppBackground(false);
  }
});
window.addEventListener('pagehide', () => forceSaveProgress());
window.addEventListener('beforeunload', () => forceSaveProgress());

function restoreRun(snap: unknown): void {
  const raw = (snap as { game?: Record<string, unknown> })?.game;
  if (!raw) return;
  const restored = Object.assign(Object.create(V2Game.prototype), raw) as V2Game;
  restored.achievements = new Set((raw.achievements as string[] | undefined) ?? []);
  restored.seenLore = new Set((raw.seenLore as string[] | undefined) ?? []);
  restored.cases = (raw.cases as V2Case[]).map((c) => ({
    ...c,
    session: Object.assign(Object.create(Session.prototype), c.session, {
      traces: (c.session as unknown as { traces?: (number[] | null | undefined | -1)[] }).traces?.map((t) => (t === -1 || t === undefined ? undefined : t)) ?? new Array(5).fill(undefined),
    }),
  }));
  restored.pausedStack = Array.isArray(raw.pausedStack) ? (raw.pausedStack as number[]) : [];
  if (DEMO) {
    restored.totalDays = 2;
    restored.caseLimit = 2;
    restored.isDemo = true;
    restored.cases = restored.cases.slice(0, 2);
    restored.activeId = Math.min(restored.activeId ?? 0, 1);
  }
  game = restored;
  const saved = snap as {
    screen?: Screen;
    postMode?: boolean;
    postAsked?: string[];
    postTurns?: Record<string, { q: string; a: string }[]>;
    deduction?: { time: number | null; scene: number | null; hintTarget?: string | null; hintLevel?: number };
    archiveEp?: ReturnType<V2Game['judge']>;
    archiveVerdict?: Parameters<V2Game['judge']>[1] | null;
    archiveWalkNote?: string;
  };
  screen = saved.screen === 'archive' ? 'archive' : (FIELD_UI && !saved.postMode ? 'field' : 'case');
  modal = null;
  pendingPostAdvance = null;
  modalWasOpen = false;
  drawerOpen = false;
  reviewMode = false;
  postMode = saved.postMode === true;
  postAsked = saved.postAsked ?? [];
  postTurns = saved.postTurns ?? {};
  deduction = saved.deduction ?? { time: null, scene: null };
  deductionError = '';
  archiveEp = saved.archiveEp ?? null;
  archiveVerdict = saved.archiveVerdict ?? null;
  archiveWalkNote = saved.archiveWalkNote ?? '';
  bystanderWho = '';
  sideFree = false;
  advocateTurns = [];
  introSeenThisSession = new Set();
  document.body.classList.remove('drawer-open');
  render();
}


function applySettings(): void {
  document.body.style.zoom = String(settings.zoom);
  if (music) music.volume = settings.volume;
}

function saveSettings(): void {
  try { localStorage.setItem('testimony.v2.settings', JSON.stringify(settings)); } catch { /* ignore */ }
  applySettings();
}

function settingsBody(): string {
  const zooms = [1, 1.1, 1.2, 1.3];
  const vols = [0, 0.12, 0.24, 0.36];
  return `<div class="settings-modal"><h2>看起来和听起来</h2>
    <h3>界面缩放</h3><div class="settings-options">${zooms.map((z) => `<button class="choice settings-option${settings.zoom === z ? ' selected' : ''}" data-act="settings-zoom" data-v="${z}">${Math.round(z * 100)}%</button>`).join('')}</div>
    <h3>音乐音量</h3><div class="settings-options">${vols.map((v) => `<button class="choice settings-option${settings.volume === v ? ' selected' : ''}" data-act="settings-volume" data-v="${v}">${v === 0 ? '关' : `${Math.round(v * 100)}%`}</button>`).join('')}</div>
    <div class="verdict-actions"><button class="btn btn-paper" data-act="close">完成</button></div></div>`;
}


function savesBody(): string {
  const slots = Array.from({ length: 3 }, (_, i) => record?.slots?.[i] ?? null);
  const hasCurrent = Boolean(record?.run) || screen !== 'menu';
  return `<div class="saves-modal"><h2>卷宗柜</h2>
    <p class="saves-lede">自动存档会继续保留当前进度；这里是三个手动存档位。</p>
    <div class="save-slots">${slots.map((s, i) => `<article class="save-slot">
      <div class="save-slot-info"><span>存档 ${String(i + 1).padStart(2, '0')}</span>${s ? `<b>${esc(s.title)}</b><p>第 ${s.day} 天 · ${clockText(s.slot)}</p><small>${esc(new Date(s.at).toLocaleString())}</small>` : '<p class="save-empty">空存档</p>'}</div>
      <div class="save-actions">
        <button class="btn btn-seal btn-sm" data-act="save-slot" data-i="${i}" ${hasCurrent ? '' : 'disabled'}>保存当前</button>
        <button class="btn btn-paper btn-sm" data-act="load-slot" data-i="${i}" ${s ? '' : 'disabled'}>读取</button>
        <button class="btn btn-paper btn-sm" data-act="delete-slot" data-i="${i}" ${s ? '' : 'disabled'}>删除</button>
      </div>
    </article>`).join('')}</div>
    <div class="verdict-actions"><button class="btn btn-paper" data-act="close">合上</button></div></div>`;
}


// ---------------------------------------------------------------- 现场模式（2D 主页 + 第一人称 3D 现场）
let fieldLoading: Promise<boolean> | null = null;
const fieldWin = window as any;
function hideFieldLayer(): void {
  document.body.classList.remove('field-mode');
  fieldWin.TestimonyField?.hide();
}
function webglOK(): boolean {
  try { return typeof WebGL2RenderingContext !== 'undefined' && !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}
function ensureField(): Promise<boolean> {
  if (fieldWin.TestimonyField) return Promise.resolve(true);
  if (!webglOK()) return Promise.resolve(false);
  if (!fieldLoading) {
    fieldLoading = new Promise<boolean>((resolve) => {
      const s = document.createElement('script');
      s.src = './field.js'; s.async = true;
      s.onload = () => resolve(Boolean(fieldWin.TestimonyField));
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
  }
  return fieldLoading;
}
async function fieldEnter(introId?: number): Promise<void> {
  if (!FIELD_UI) {
    screen = 'case'; musicTrack('case');
    if (introId !== undefined) openIntro(introId); else casePage();
    return;
  }
  const ok = await ensureField();
  if (!ok) {
    // 老旧 WebView / 无 WebGL2：自动退回经典卷宗界面，保证还能玩。
    screen = 'case'; musicTrack('case');
    if (introId !== undefined) openIntro(introId); else casePage();
    return;
  }
  screen = 'field';
  modal = null; modalWasOpen = false;
  document.body.classList.remove('modal-open'); document.documentElement.classList.remove('modal-open');
  document.body.classList.add('field-mode');
  app.innerHTML = '';
  fieldWin.TestimonyField!.mount(fieldWin.__v2FieldBridge);
  musicTrack('case');
  if (introId !== undefined) openIntro(introId); else fieldWin.TestimonyField!.show();
}
const fieldBridge = {
  getGame: () => game,
  hud: () => ({ day: game.day, days: game.totalDays, slot: clockText(game.slot), left: durationText(game.timeLeft), demo: game.isDemo }),
  isModalOpen: () => Boolean(modal),
  openIntro: (id: number) => { openIntro(id); },
  openTalk: (p: number) => {
    const c = game.current; if (!c || c.status !== 'active') return;
    game.ensureTalk(c, p);
    openModal({ kind: 'talk', p });
  },
  openPlace: (L: number) => { if (!game.current) return; placeLines = []; openModal({ kind: 'place', L }); },
  fieldLook: (L: number) => {
    const c = game.current; if (!c || c.status !== 'active') return;
    if (!c.looked.includes(L)) c.looked.push(L);
    placeLines = PLACE_DETAILS[L] ?? PLACE_DETAILS[0]!;
    openModal({ kind: 'place', L });
  },
  fieldSurvey: (L: number) => {
    const c = game.current; if (!c || c.status !== 'active') return;
    if (c.session.traces[L] === undefined) {
      game.survey(c, L);
      if (game.over) { renderEnding(); return; }
      if (game.pending.length) { openModal({ kind: 'event' }); return; }
    }
    placeLines = [];
    openModal({ kind: 'place', L });
  },
  openVerdict: () => {
    if (game.current?.deductionCommitted) { openModal({ kind: 'verdict' }); return; }
    deductionError = '';
    verdictDraft = { kind: null, target: null };
    openModal({ kind: 'deduction' });
  },
  openClassic: () => {
    if (game.over) { renderEnding(); return; }
    screen = 'case'; hideFieldLayer(); casePage();
  },
  backToMenu: () => {
    saveProgress();
    screen = 'menu'; modal = null; musicTrack('menu'); menu();
  },
  openArchiveIndex: () => { openModal({ kind: 'archive-index' }); },
  archiveContinue: () => {
    if (game.nextCase()) {
      reviewMode = false; postMode = false; postAsked = []; postTurns = {}; deduction = { time: null, scene: null }; deductionError = ''; bystanderWho = ''; advocateTurns = [];
      void fieldEnter(game.activeId);
    } else if (game.over) { renderEnding(); } else { openModal({ kind: 'town' }); }
  },
  save: () => saveProgress(),
};
fieldWin.__v2FieldBridge = fieldBridge;

function render(): void {
  const closedModal = modalWasOpen && !modal;
  modalWasOpen = Boolean(modal);
  if (!modal) { document.body.classList.remove('modal-open'); document.documentElement.classList.remove('modal-open'); }
  if (game.over) { renderEnding(); return; }
  if (modal) { renderModal(); return; }
  if (screen === 'field') {
    if (checkDeadline()) return;
    if (!fieldWin.TestimonyField) {
      app.innerHTML = '<div class="field-loading">正在走进现场……</div>';
      void fieldEnter();
      return;
    }
    document.body.classList.add('field-mode');
    app.innerHTML = '';
    fieldWin.TestimonyField.show();
    return;
  }
  hideFieldLayer();
  if (screen === 'menu') menu();
  else if (screen === 'prologue') renderPrologue();
  else if (screen === 'archive') renderArchive();
  else if (screen === 'board') board();
  else casePage();
  if (closedModal) window.scrollTo(0, modalScrollY);
}

/** 关闭当前弹窗/对话后，才处理被推迟的跨天/下一案跳转。 */
function closeModalAndResume(): void {
  const prevDay = pendingPostAdvance;
  pendingPostAdvance = null;
  modal = null;
  if (prevDay !== null && maybeShowNextCase(prevDay)) return;
  render();
}

function openModal(m: NonNullable<Modal>): void {
  if (checkDeadline()) return;
  if (screen === 'case' || screen === 'archive' || screen === 'field') saveProgress();
  const sameKind = modal?.kind === m.kind;
  const prevTop = sameKind ? (document.querySelector<HTMLElement>('.modal-card')?.scrollTop ?? 0) : 0;
  if (!modal) {
    modalWasOpen = true;
    modalScrollY = window.scrollY;
  }
  modal = m;
  document.body.classList.add('modal-open');
  document.documentElement.classList.add('modal-open');
  renderModal();
  const card = document.querySelector<HTMLElement>('.modal-card');
  if (card) {
    const chatKinds: Array<NonNullable<Modal>['kind']> = ['talk', 'posttalk', 'bystander', 'advocate', 'place'];
    // An error belongs at the top of the deduction; changing an option keeps the readers place.
    if (chatKinds.includes(m.kind)) {
      // Keep the latest exchanged line / extraction result visible instead of resetting to the top.
      card.scrollTop = card.scrollHeight;
      const log = card.querySelector<HTMLElement>('.dialogue-log');
      if (log) log.scrollTop = log.scrollHeight;
    } else if (m.kind === 'deduction' && deductionError) card.scrollTop = 0;
    else if (sameKind) card.scrollTop = Math.min(prevTop, Math.max(0, card.scrollHeight - card.clientHeight));
  }
}

function performWait(): void {
  game.waitDay();
  if (game.over) { renderEnding(); return; }
  if (game.pending.length) { openModal({ kind: 'event' }); return; }
  casePage();
}

function toggleMusic(): void {
  musicOn = !musicOn;
  if (music) {
    if (musicOn && !appInBackground) music.play().catch(() => {});
    else music.pause();
  }
  render();
}

function confirmBody(action: 'wait' | 'submit' | 'reopen', id?: number): string {
  if (action === 'wait') {
    const c = game.current;
    const next = game.cases[game.activeId + 1];
    const todayLeft = 10 - game.slot;
    const reopened = c?.reopened === true;
    return `<div class="confirm-modal">
      <p class="eyebrow">时间不会回头</p>
      <h2>${reopened ? `等到明天，继续查「${esc(c?.title ?? '当前案件')}」？` : `放弃「${esc(c?.title ?? '当前案件')}」？`}</h2>
      <p>现在等到明天，今天剩下的 <b>${durationText(todayLeft)}</b>会直接跳过。${reopened ? '这一案已经重新开启，不会被归档；明天可以继续查。' : '这一案会按<strong>存疑</strong>归档，不能再补问、补查，也不能再改判。'}</p>
      <p class="confirm-note">${next ? `明天会打开下一案：${esc(next.title)}。` : '这是最后一案；等到明天会直接进入结局。'}</p>
      <div class="verdict-actions"><button class="btn btn-paper" data-act="close">继续查案</button><button class="btn btn-seal" data-act="confirm-yes" data-action="wait">${reopened ? '等到明天' : '放弃本案，等到明天'}</button></div>
    </div>`;
  }
  if (action === 'reopen') {
    const c = id !== undefined ? game.cases[id] : game.current;
    const info = c ? game.reopenInfo(c) : { cost: 0, reason: '找不到这一案。' };
    if (!c || info.reason) {
      return `<div class="confirm-modal"><p class="eyebrow">超时归档</p><h2>现在不能重开</h2><p>${esc(info.reason)}</p><div class="verdict-actions"><button class="btn btn-paper" data-act="close">知道了</button></div></div>`;
    }
    const paused = game.current && game.current.id !== c.id && game.current.status === 'active' ? game.current : null;
    return `<div class="confirm-modal">
      <p class="eyebrow">超时归档 · 重新开启</p>
      <h2>花 ${info.cost} 小时重开「${esc(c.title)}」？</h2>
      <p>重开后，这一案会回到可调查状态，<b>不再限时</b>；后续问人、盘查照常花时间。</p>
      <p class="confirm-note">${paused ? `当前「${esc(paused.title)}」会先暂停；等这一案判决归档后可以回到它（不会因这段时间超时）。` : '重开后从当前时间继续。'} 重开后剩余 ${durationText(game.timeLeft - info.cost)}。</p>
      <div class="verdict-actions"><button class="btn btn-paper" data-act="close">先不重开</button><button class="btn btn-seal" data-act="confirm-yes" data-action="reopen" data-id="${c.id}">花 ${info.cost} 小时重开</button></div>
    </div>`;
  }
  const hasNext = game.activeId < game.cases.length - 1;
  const solved = game.cases.filter((x) => x.status === 'solved').length;
  return `<div class="confirm-modal">
    <p class="eyebrow">落笔之前</p>
    <h2>${game.isDemo ? '结束试玩？' : hasNext ? '提前交卷？' : '交卷？'}</h2>
    <p>${game.isDemo ? '试玩会在这里结束。' : `还有 <b>${durationText(game.timeLeft)}</b>没有用完。现在交卷，剩下的日子会直接跳过，未归档的案件不再审理。`}</p>
    <p class="confirm-note">${game.isDemo ? `已经交出 ${solved} / ${game.cases.length} 份判决。` : `目前归档 ${solved} / ${game.cases.length} 案。交卷后不能再补问、补查或改判。`}</p>
    <div class="verdict-actions"><button class="btn btn-paper" data-act="close">继续查案</button><button class="btn btn-seal" data-act="confirm-yes" data-action="submit">${game.isDemo ? '结束试玩' : '确认交卷'}</button></div>
  </div>`;
}

function renderModal(): void {
  if (!modal) { render(); return; }
  let body = '';
  let title = '';
  if (modal.kind === 'intro') {
    const c = game.cases[modal.id]!;
    const script = CASE_SCRIPTS[c.id]!;
    const prev = game.cases[c.id - 1];
    const badPrev = prev?.verdict && (prev.status === 'failed' || prev.session.judgeWasRight() === false || prev.deductionCorrect === false);
    title = `${script.chapter} · ${script.title}`;
    body = `<div class="intro-modal"><p class="eyebrow">新案</p><h2>${esc(script.title)}</h2>${script.intro.map((x)=>`<p>${annotate(castify(c,x))}</p>`).join('')}
      ${badPrev ? '<p class="ng-line">上一案的判决没有站住。镇公所的人把新卷宗放下时，没有看你。</p>' : ''}
      ${game.loop > 1 ? '<p class="ng-line">门口有人看了你很久，说：我看你好眼熟，是不是在哪见过你？</p>' : ''}
      <p class="links">${script.links.map((l)=>`<button class="link" data-act="lore" data-id="${l.page}">${esc(l.label)}</button>`).join('')}</p>
      <button class="btn btn-seal" data-act="intro-close" data-id="${c.id}">打开卷宗</button></div>`;
  } else if (modal.kind === 'lore') {
    const page = LORE.find((l)=>l.id===(modal as { id: string }).id) ?? LORE[0]!;
    title = page.title;
    body = `<div class="lore-modal">${page.lines.map((x)=>`<p>${annotate(x)}</p>`).join('')}<button class="btn btn-paper" data-act="close">合上</button></div>`;
    game.visitLore(page.id);
    syncRecordMeta();
  } else if (modal.kind === 'talk') {
    body = talkBody(modal.p);
  } else if (modal.kind === 'saves') {
    body = savesBody();
    title = '存档';
  } else if (modal.kind === 'settings') {
    body = settingsBody();
    title = '设置';
  } else if (modal.kind === 'deduction') {
    body = deductionBody();
    title = '定案推演';
  } else if (modal.kind === 'archive-index') {
    title = '归档卷宗';
    body = archiveIndexBody();
  } else if (modal.kind === 'prior') {
    body = priorCaseBody(modal.id);
  } else if (modal.kind === 'posttalk') {
    body = postTalkBody(modal);
  } else if (modal.kind === 'place') {
    body = placeBody(modal.L);
  } else if (modal.kind === 'bystander') {
    body = bystanderBody(modal.b);
  } else if (modal.kind === 'advocate') {
    body = advocateBody();
  } else if (modal.kind === 'town') {
    title = '人物支线';
    body = townBody();
  } else if (modal.kind === 'verdict') {
    body = verdictBody();
    title = '写判决书';
  } else if (modal.kind === 'epilogue') {
    title = modal.title;
    body = `<div class="epilogue-modal">${modal.text.map((x)=>`<p>${esc(x)}</p>`).join('')}<button class="btn btn-seal" data-act="epilogue-close">合上卷宗</button></div>`;
  } else if (modal.kind === 'event') {
    const ev = game.pending[0];
    if (!ev) { modal = null; render(); return; }
    const ec = game.cases[ev.caseId] ?? game.current;
    title = castify(ec, ev.event.title);
    body = `<div class="event-modal"><p class="eyebrow">意外</p><h2>${esc(castify(ec, ev.event.title))}</h2><p>${esc(castify(ec, ev.event.text))}</p>
      <div class="choices">${ev.event.choices.map((ch,i)=>`<button class="choice" data-act="event-choice" data-i="${i}"><b>${String.fromCharCode(65+i)}</b>${esc(castify(ec, ch.label))}</button>`).join('')}</div></div>`;
  } else if (modal.kind === 'confirm') {
    body = confirmBody(modal.action, modal.id);
  } else if (modal.kind === 'ach') {
    body = achievementsBody();
    title = '成就';
  } else if (modal.kind === 'help') {
    title = '怎么玩';
    body = `<div class="help-modal"><p>${DEMO ? '试玩版开放前两天、前两案，共 20 个小时。' : '六天，六十个小时。'}问人 / 查地方各花 1 小时；追问、对质、核对自首、写判决不花时间。</p><p>点人打开对话；点地方可以盘查（1 小时），也可以不花时间“看门窗和地面”（每个地方免费看一次）。<b>每案的物证线索会在开局随机分布在“看”和“盘查”里：两种方式都可能找到物证</b>，找到时会在盘查页当场显示，并记入卷宗。询问只得到口供和行踪，不会直接给物证。</p><p>盘查得到的“盘查名单”是当夜在那个地方查到的人；它和现场物证是两回事。说法和名单对不上时，可以拿名单与人对质。</p><p>推演只能敲定一次。敲定后不能修改，接下来选择怎么结案；确认判决后立刻归档。还原程度（对上的项 / 全部项）越高，判决后深究案件越省时间（最多原价，最少 30 分钟）。</p><p>因超时归档的案件，可以在案后第一天花 5 小时、第二天花 3 小时重新开启；重开后不再限时，继续问人、盘查照常花时间。重开旧案时，当前案会暂停，等旧案判决后再回来。</p><p>每天开始时可能发生意外事件，三选一；有些选择会给你线索，有些会浪费时间，极少数会要你的命。</p><p>案件原貌、当天真实去向与人物支线，不在单案归档时公布，而在全部任期结束后的“完整剧情”里一起展开。</p><p>推演里的提示不会替你说出没查到的内容：线索不够时，会先让你回卷宗补查；线索够了才逐层给提示。提示不花时间。</p><p>带虚线的词是旧时说法或案子里的物件，光标停上去能看到简略解释。</p><p>“等到明天”会跳过今天剩下的时间；如果手头的案子还没判，它会按存疑归档。交卷前也会再确认一次。应用切到后台会暂停音乐，并在退到后台或离开前强制保存进度。</p>${MOBILE ? '' : '<p class="help-keys">快捷键：<b>D</b> 调查 · <b>V</b> 写判决书 · <b>M</b> 音乐 · <b>?</b> 玩法 · <b>Esc</b> 关闭</p>'}${DEMO ? '<p class="ng-line">完整版包含六天、六案，以及判决之后对每个人的追问。</p>' : ''}<button class="btn btn-seal" data-act="close">知道了</button></div>`;
  }
  app.innerHTML = `${screen === 'menu' ? '<div class="grain"></div>' : ''}<div class="modal-backdrop"><div class="modal-card ${modal.kind === 'verdict' ? 'verdict-paper' : ''}">${title?`<h2 class="modal-title">${esc(title)}</h2>`:''}<button class="modal-x" data-act="close">关闭</button>${body}</div></div>`;
}

function talkBody(p: number): string {
  const c = game.current;
  syncEvidence(c);
  const prof = person(c, p);
  const s = c.session;
  const claim = s.claims[p];
  const ref = s.refutation(p);
  const asked = claim !== null;
  const turns = c.dialogue[p] ?? [];
  const extra = ref ? `<p class="refute">${ref.kind==='elsewhere'?`${LOCS[ref.loc]}的盘查名单里有他。`:`${LOCS[claim!]}的盘查名单里没有他。`}</p>` : '';
  const choices: string[] = [];
  if (!asked) {
    choices.push(`<button class="choice" data-act="ask" data-p="${p}"><b>问</b>那天夜里，你在哪？<small>花 1 小时</small></button>`);
    if (!c.flavored.includes(p)) choices.push(`<button class="choice" data-act="flavor" data-p="${p}"><b>聊</b>从镇上的收成、家里、工作慢慢聊起。<small>（再看他最近在愁什么；花 1 小时）</small></button>`);
  } else {
    if (!c.followed.includes(p)) choices.push(`<button class="choice" data-act="follow" data-p="${p}"><b>追</b>那晚你还看见谁？<small>不花时间</small></button>`);
    if (ref && !c.confronted.includes(p)) choices.push(`<button class="choice" data-act="confront" data-p="${p}"><b>对</b>把盘查名单摊在他面前。<small>不花时间</small></button>`);
    const cf = s.meta.confession;
    if (cf && cf.who === p && !s.confessionChecked) choices.push(`<button class="choice" data-act="examine"><b>核</b>核对自首。<small>不花时间</small></button>`);
    if (!c.flavored.includes(p)) choices.push(`<button class="choice" data-act="flavor" data-p="${p}"><b>聊</b>从镇上的收成、家里、工作慢慢聊起。<small>（再看他最近在愁什么；花 1 小时）</small></button>`);
  }
  const detailSteps = [
    prof.detailQuestion && prof.detail ? { q: prof.detailQuestion, a: prof.detail } : null,
    prof.detail2Question && prof.detail2 ? { q: prof.detail2Question, a: prof.detail2 } : null,
    prof.detail3Question && prof.detail3 ? { q: prof.detail3Question, a: prof.detail3 } : null,
  ].filter((x): x is { q: string; a: string } => x !== null);
  const detailStep = c.detailStage[p] ?? 0;
  if (c.flavored.includes(p) && detailStep < detailSteps.length) {
    choices.push(`<button class="choice" data-act="detail" data-p="${p}"><b>${detailStep === 0 ? '细' : '续'}</b>${esc(detailSteps[detailStep]!.q)}<small>（不花时间，只问一次）</small></button>`);
  }
  if (c.flavored.includes(p) && !c.whyAsked.includes(p)) {
    choices.push(`<button class="choice" data-act="why" data-p="${p}"><b>问</b>${esc(prof.whyQuestion ?? '为什么？')}<small>（不花时间，只问一次）</small></button>`);
  }
  const witnessIndex = c.cast.findIndex((_, slot) => slot !== p);
  const witness = witnessIndex >= 0 ? person(c, witnessIndex) : null;
  if (c.whyAsked.includes(p) && prof.refuse && prof.secondhand && witness && !c.secondhandAsked.includes(p)) {
    choices.push(`<button class="choice" data-act="why-other" data-p="${p}"><b>问</b>去问${esc(witness.name)}。<small>（不花时间）</small></button>`);
  }
  choices.push(`<button class="choice" data-act="close"><b>退</b>${asked ? '让他走。' : '先不问了。'}</button>`);
  const log = turns.map((t) => t.who === 'stage'
    ? `<p class="dialog-stage">${esc(t.text)}</p>`
    : `<div class="dialog-row ${t.who === 'you' ? 'you' : 'them'}"><span>${t.who === 'you' ? '你' : esc(prof.name)}</span><p>${annotate(t.text)}</p></div>`).join('');
  return `<div class="talk-modal"><div class="talk-head">${avatar(prof)}<div><h2>${esc(prof.name)}</h2><p>${esc(prof.role)}</p></div></div>
    ${game.priorFor(c,p) ? `<p class="prior-line">他看了你一眼：“上次在${esc(game.priorFor(c,p)!)}，你也是这么问的。”</p>` : game.loop > 1 ? `<p class="ng-line">${esc(prof.ng ?? '我是不是在哪见过你？')}</p>` : ''}
    <div class="dialogue-log">${log}</div>
    ${extra}
    <div class="choices">${choices.join('')}</div></div>`;
}

const PLACE_DETAILS: string[][] = [
  [
    '门是从里面闩上的。门闩上有一道新划痕，像是被人用刀拨过。',
    '桌上两只杯子，一只还有水，另一只倒扣着。',
    '地上有扫过的痕迹，扫帚印一直延伸到桌脚。',
    '隔壁的人说，昨晚没听见争吵；但狗叫过。',
  ],
  [
    '书桌的抽屉半开着，里面只剩几张空白信纸。',
    '窗台上的灰被人抹掉一块，形状像一只手。',
    '墙角有一只烧过的纸团，边缘还能看见“石场”两个字。',
    '书架最上层空着一格，尺寸刚好放一本账。',
  ],
  [
    '灶膛是冷的，锅底却有一层新灰。',
    '水缸只装了半缸，缸沿上搭着一块湿布。',
    '碗柜里多摆了一副碗筷，没有人用过。',
    '后门通向一条窄巷，巷口有新鲜的脚印。',
  ],
  [
    '花圃里的土被翻过，靠墙的一垄还没长草。',
    '晾衣绳上搭着一件男人的外套，袖口有泥。',
    '石阶缝里卡着一小片白灰，和井台边的一样。',
    '院墙不高，翻过去就是石场旧路。',
  ],
  [
    '车库门没有锁，门轴却被人上过油。',
    '地上有两道拖痕，从门口一直延伸到墙角。',
    '车斗里铺着一层新稻草，下面压着半截麻绳。',
    '墙上挂着一串钥匙，少了一把。',
  ],
];

function postTalkBody(m: { p?: number; b?: string }): string {
  const c = game.current;
  const prof = m.p !== undefined
    ? person(c, m.p)
    : (TOWN.find((x) => x.id === m.b) ?? TOWN[0]!);
  const key = m.p !== undefined ? `p:${m.p}` : `b:${m.b}`;
  const turns = postTurns[key] ?? [];
  const preTurns = m.b ? (c.bystanderDialogue[m.b] ?? []) : [];
  const askedBefore = m.p !== undefined ? c.knowledge[m.p] !== undefined : preTurns.length > 0;
  const preDetail = m.p !== undefined ? (c.detailStage[m.p] ?? 0) : 0;
  const askedDetail = preDetail > 0;
  const askedWhy = m.p !== undefined && c.whyAsked.includes(m.p);
  const has = (kind: string): boolean => postAsked.includes(`${key}:${kind}`);
  const costText = (kind: 'after' | 'before' | 'detail' | 'why'): string => durationText(postCostFor(c, prof, kind));
  const ratioPct = Math.round(caseDeductionRatio(c) * 100);
  const choices: string[] = [];
  if (!has('after')) choices.push(`<button class="choice" data-act="post-question" data-kind="after" data-p="${m.p ?? ''}" data-b="${m.b ?? ''}"><b>后</b>判决之后，你打算怎么办？<small>（花 ${costText('after')}）</small></button>`);
  if (!askedBefore && !has('before') && prof.tell) choices.push(`<button class="choice" data-act="post-question" data-kind="before" data-p="${m.p ?? ''}" data-b="${m.b ?? ''}"><b>前</b>案发前，你做了什么？<small>（花 ${costText('before')}）</small></button>`);
  const detailOpen = askedBefore || has('before');
  if (detailOpen && !askedDetail && !has('detail') && prof.detailQuestion && prof.detail) choices.push(`<button class="choice" data-act="post-question" data-kind="detail" data-p="${m.p ?? ''}" data-b="${m.b ?? ''}"><b>细</b>${esc(prof.detailQuestion)}<small>（花 ${costText('detail')}）</small></button>`);
  if (detailOpen && (preDetail >= 1 || has('detail')) && preDetail < 2 && !has('detail2') && prof.detail2Question && prof.detail2) choices.push(`<button class="choice" data-act="post-question" data-kind="detail2" data-p="${m.p ?? ''}" data-b="${m.b ?? ''}"><b>续</b>${esc(prof.detail2Question)}<small>（花 ${costText('detail')}）</small></button>`);
  if (detailOpen && (preDetail >= 2 || has('detail2')) && preDetail < 3 && !has('detail3') && prof.detail3Question && prof.detail3) choices.push(`<button class="choice" data-act="post-question" data-kind="detail3" data-p="${m.p ?? ''}" data-b="${m.b ?? ''}"><b>续</b>${esc(prof.detail3Question)}<small>（花 ${costText('detail')}）</small></button>`);
  if ((askedBefore || has('before')) && !askedWhy && !has('why') && prof.whyQuestion && prof.why) choices.push(`<button class="choice" data-act="post-question" data-kind="why" data-p="${m.p ?? ''}" data-b="${m.b ?? ''}"><b>问</b>${esc(prof.whyQuestion)}<small>（花 ${costText('why')}）</small></button>`);
  choices.push(`<button class="choice" data-act="close"><b>退</b>${turns.length || preTurns.length ? '不再问了。' : '先不问了。'}</button>`);
  const preLog = preTurns.map((t) => `<div class="dialog-row you"><span>你</span><p>${annotate(t.q)}</p></div><div class="dialog-row them"><span>${esc(prof.name)}</span><p>${annotate(t.a)}</p></div>`).join('');
  const postLog = turns.map((t) => `<div class="dialog-row you"><span>你</span><p>${annotate(t.q)}</p></div><div class="dialog-row them"><span>${esc(prof.name)}</span><p>${annotate(t.a)}</p></div>`).join('');
  return `<div class="talk-modal"><p class="eyebrow">判决之后</p>
    <div class="talk-head">${avatar(prof)}<div><h2>${esc(prof.name)}</h2><p>${esc(prof.role)} · ${prof.age} 岁</p></div></div>
    <p class="post-bonus">本案推演还原程度 <b>${ratioPct}%</b> · 判决后深究已按比例缩短用时（最低 30 分钟）</p>
    <div class="dialogue-log">${preTurns.length || turns.length
      ? `${preTurns.length ? '<p class="dialog-stage">（判案前）</p>' : ''}${preLog}${turns.length ? '<p class="dialog-stage">（判案后）</p>' : ''}${postLog}`
      : '<p class="dialog-stage">（他看了你一眼，没有先开口。）</p>'}</div>
    <div class="choices">${choices.join('')}</div></div>`;
}

function placeBody(L: number): string {
  const c = game.current;
  syncEvidence(c);
  const s = c.session;
  const tr = s.traces[L];
  const names = tr && tr.length ? tr.map((p) => personName(c, p)).join('、') : '';
  const state = tr === undefined ? '还没有盘查。' : tr === null ? '没有查到可核对的人。' : names ? `盘查名单：${names}。` : '盘查名单是空的。';
  const intro = [
    '你站在门口。屋里比外面冷，光线从窗纸后面透进来。',
    '地上有扫过的痕迹，桌脚的灰里留着一道印子。',
    '隔壁的人站在自己门口，没有过来，也没有走开。',
    '你把这里看了一眼，又看了一眼。',
  ][L % 4]!;
  const choices = tr === undefined
    ? `<button class="choice" data-act="survey-go" data-l="${L}"><b>查</b>开始盘查。<small>花 1 小时</small></button>
       ${c.looked.includes(L) ? '' : `<button class="choice" data-act="place-flavor" data-l="${L}"><b>看</b>看门窗和地面，找现场物证线索。<small>不花时间，每处只看一次</small></button>`}
       <button class="choice" data-act="close"><b>退</b>先不查这里。</button>`
    : `${c.looked.includes(L) ? '' : `<button class="choice" data-act="place-flavor" data-l="${L}"><b>看</b>看门窗和地面，找现场物证线索。<small>不花时间，每处只看一次</small></button>`}
       <button class="choice" data-act="close"><b>合</b>把这里记进卷宗。</button>`;
  const evidenceGain = evidenceAtPlace(c, L);
  const gainHtml = evidenceGain.length
    ? `<div class="evidence-gain"><p class="evidence-gain-title">取得物证</p>${evidenceGain.map((d) => `<div class="evidence-gain-item"><b>${esc(d.name)}</b><p>${annotate(d.desc)}</p></div>`).join('')}</div>`
    : '';
  return `<div class="place-modal"><p class="eyebrow">盘查</p><h2>${esc(LOCS[L])}</h2>
    <p class="narration">（${annotate(intro)}）</p>
    ${placeLines.length ? `<div class="talk-lines">${placeLines.map((x)=>`<p>${annotate(x)}</p>`).join('')}</div>` : ''}
    <p class="place-result">${esc(state)}</p>
    ${gainHtml}
    <div class="choices">${choices}</div></div>`;
}

function townBody(): string {
  const alive = TOWN.filter((_, i) => !game.convicted.includes(i));
  return `<div class="town-modal"><p class="town-lede">城关镇${alive.length}个人。名册上只有名字、职业和年龄；他们各自瞒了什么，得听他们自己说，或者听街上的人说。${game.convicted.length ? '已经判刑的人，不在镇上了。' : ''}</p>
    <div class="town-grid">${TOWN.map((p, i) => {
      if (game.convicted.includes(i)) return '';
      const gone = game.day >= 5 && game.missing?.id === p.id;
      return `<article class="town-card${gone ? ' gone' : ''}">${avatar(p)}<div><h3>${esc(p.name)}</h3><p class="town-role">${esc(p.role)} · ${p.age} 岁</p><p>${gone ? '第五天起，不在镇上。' : '镇上的熟人。'}</p></div></article>`;
    }).join('')}</div>
    <button class="btn btn-paper" data-act="close">合上名册</button></div>`;
}

function bystanderBody(id: string): string {
  const c = game.current;
  const b = TOWN.find((p) => p.id === id) ?? TOWN[0]!;
  const asked0 = c.bystanderAsked.includes(`${b.id}:0`);
  const asked1 = c.bystanderAsked.includes(`${b.id}:1`);
  const turns = (c.bystanderDialogue[b.id] ?? []).map((t) => `<div class="dialog-row you"><span>你</span><p>${annotate(t.q)}</p></div><div class="dialog-row them"><span>${esc(b.name)}</span><p>${annotate(t.a)}</p></div>`).join('');
  const choices: string[] = [];
  const cost = sideFree ? '不花时间' : '花 1 小时';
  if (!asked0) choices.push(`<button class="choice" data-act="bystander-ask" data-b="${b.id}" data-direct="0"><b>聊</b>从镇上的收成、家里、工作慢慢聊起，再把话头绕到他最近在愁什么。<small>（${cost}）</small></button>`);
  if (!asked1) choices.push(`<button class="choice" data-act="bystander-ask" data-b="${b.id}" data-direct="1"><b>直</b>问案子里的人最近是不是不对劲。<small>（${cost}）</small></button>`);
  choices.push(`<button class="choice" data-act="close"><b>退</b>不耽误他干活。</button>`);
  return `<div class="bystander-modal"><div class="talk-head">${avatar(b)}<div><h2>${esc(b.name)}</h2><p>${esc(b.role)} · 镇上的人</p></div></div>
    <p class="narration">（他在这条街上住了很多年。）</p>
    <div class="dialogue-log"><p class="dialog-stage">（他放下手里的活，先看了你一眼。）</p><div class="dialog-row them"><span>${esc(b.name)}</span><p>“${esc(b.hello ?? '你来了。')}”</p></div>${turns}</div>
    <div class="choices">${choices.join('')}</div></div>`;
}

function advocateBody(): string {
  const a = game.advocateFor(game.current);
  if (!a) return '<p>没有人替他说话。</p>';
  const c = game.current;
  const asked0 = c.advocateAsked.includes('0');
  const asked1 = c.advocateAsked.includes('1');
  const turns = advocateTurns.map((t) => `<div class="dialog-row ${t.who === 'you' ? 'you' : 'them'}"><span>${t.who === 'you' ? '你' : esc(a.who.name)}</span><p>${annotate(t.text)}</p></div>`).join('');
  const choices: string[] = [];
  if (!asked0) choices.push(`<button class="choice" data-act="advocate-ask" data-direct="0"><b>听</b>让他把话说完。<small>（花 1 小时）</small></button>`);
  if (!asked1) choices.push(`<button class="choice" data-act="advocate-ask" data-direct="1"><b>直</b>问：你是在替谁遮掩？<small>（花 1 小时）</small></button>`);
  choices.push(`<button class="choice" data-act="close"><b>退</b>不听了。</button>`);
  return `<div class="advocate-modal"><p class="eyebrow">街坊</p><h2>${esc(a.who.name)}替${esc(a.target.name)}说话</h2>
    <div class="talk-head">${avatar(a.who)}<div><h3>${esc(a.who.name)}</h3><p>${esc(a.who.role)}</p></div></div>
    <p class="narration">（${esc(a.who.name)}住在这条街上，和${esc(a.target.name)}不是亲戚。）</p>
    <div class="dialogue-log"><p class="dialog-stage">（他把手在围裙上擦了两下。）</p><div class="dialog-row them"><span>${esc(a.who.name)}</span><p>“${esc(a.who.hello ?? '你来了。')}”</p></div>${turns}</div>
    <div class="choices">${choices.join('')}</div></div>`;
}

function showArchive(v: Parameters<V2Game['judge']>[1]): void {
  const c = game.current;
  const score = deductionScoreFor(c);
  c.deductionRatio = score.ratio;
  c.deductionCorrect = score.correct === score.total;
  const ep = game.judge(c, v);
  if (!ep) return;
  c.epilogue = ep;
  archiveEp = ep;
  archiveVerdict = v;
  modal = null;
  pendingPostAdvance = null;
  modalWasOpen = false;
  archiveWalkNote = '';
  document.body.classList.remove('modal-open');
  document.documentElement.classList.remove('modal-open');
  reviewMode = false;
  postMode = false;
  postAsked = [];
  postTurns = {};
  screen = 'archive';
  drawerOpen = false;
  document.body.classList.remove('drawer-open');
  renderArchive();
  deduction = { time: null, scene: null };
  deductionError = '';
}

function archiveVerdictText(v: Parameters<V2Game['judge']>[1]): string {
  if (v.kind === 'accuse') return `起诉 ${personName(game.current, v.target)}`;
  if (v.kind === 'suspend') return '存疑，不予起诉';
  return '压下，改记失踪';
}

const POST_TAILS: Record<string, string> = {
  lin: '车钥匙我交了。车队停了我的班，等法院回话。账上那页我认，钱我没拿。',
  zhou: '我弟媳还在县里。她男人出了事，她明天就得回来。卫生院那边，我已经把停职申请递上去了。',
  xu: '字据我烧了。顶职的名额给了别人，我明天回乡下。父亲的赔偿款，还是没有着落。',
  shen: '学校让我先停课。我男人把先进让了。街上的人爱说什么说什么，我不再解释。',
  bai: '借条我交上去了。粮站让我回家等通知，保管员的钥匙已经收了。家里的口粮，先借着。',
  song: '证明的存根我烧了。兽医站让我写检查。家属那边，丧葬费已经领了，退不回去。',
  cheng: '胶片交给法院了。放映队停了我的机器。石场的人今晚会来找我，我知道。',
  wan: '信还锁在柜子里。邮电所的人来问过，我说忘了。十二年前的事，忘不了。',
  luo: '第二本账在夹层。法院封了石场办公室。我今晚不回去，就在这里等。',
  wen: '药方是我改的。药铺先关了门。附子已经收进柜子，谁来问，我都不认。',
  hao: '表我交了。粮站让我停职。表妹明天来，我让她别进镇。',
  zhu: '柜台我站不下去了。供销社让我回家。林伯川的包，我没打开；现在也不想知道了。',
  liu: '孩子的事我说了。接生婆的牌子摘了。那家人要是来问，我就说不知道。',
  han: '学生的年龄我改的。学校让我停课。他还能不能考，我不知道；名字不能再说了。',
  jia: '铁盒我看见了。食堂让我回家。后山那条路，我以后不走了。',
  shao: '章我交了。信用社让我停职。白振东的底单，我留着；谁来找，我就给谁。',
  luo2: '纸条我交了。裁缝铺还开着。那件棉袄我留着，暗袋里还有半张地址。',
  han2: '柜子我打了。法院让我随叫随到。夹层的钥匙，我确实没有；谁拿走的，你们自己查。',
};

const POST_COSTS: Record<string, { after: number; before: number; detail: number; why: number }> = {
  lin: { after: 1, before: 2, detail: 2, why: 2 },
  zhou: { after: 1, before: 2, detail: 2, why: 2 },
  xu: { after: 1, before: 1, detail: 1, why: 2 },
  shen: { after: 1, before: 1, detail: 1, why: 1 },
  bai: { after: 1, before: 2, detail: 2, why: 2 },
  song: { after: 1, before: 2, detail: 2, why: 2 },
  cheng: { after: 1, before: 1, detail: 1, why: 2 },
  wan: { after: 1, before: 1, detail: 1, why: 2 },
  luo: { after: 1, before: 2, detail: 2, why: 2 },
  wen: { after: 1, before: 1, detail: 1, why: 1 },
  hao: { after: 1, before: 1, detail: 1, why: 2 },
  zhu: { after: 1, before: 1, detail: 1, why: 1 },
  liu: { after: 1, before: 2, detail: 2, why: 2 },
  han: { after: 1, before: 1, detail: 1, why: 1 },
  jia: { after: 1, before: 1, detail: 1, why: 2 },
  shao: { after: 1, before: 1, detail: 1, why: 1 },
  luo2: { after: 1, before: 1, detail: 1, why: 2 },
  han2: { after: 1, before: 1, detail: 1, why: 2 },
};

function caseDeductionRatio(c: V2Case): number {
  return typeof c.deductionRatio === 'number' ? c.deductionRatio : c.deductionCorrect === true ? 1 : 0;
}

/**
 * 判决后深究案件的时间代价：以敲定推演的还原程度缩减：
 * 还原 0% → 原价；还原 100% → 最低 30 分钟；中间按比例，最多原值、最少 30 分钟。
 */
function postCostFor(c: V2Case, prof: ReturnType<typeof person>, kind: 'after' | 'before' | 'detail' | 'why'): number {
  const base = (POST_COSTS[prof.id] ?? { after: 1, before: 2, detail: 2, why: 2 })[kind] ?? 2;
  const ratio = Math.max(0, Math.min(1, caseDeductionRatio(c)));
  const raw = base * (1 - ratio);
  return Math.min(base, Math.max(0.5, Math.round(raw * 2) / 2));
}

function postVerdictLine(c: V2Case, prof: ReturnType<typeof person>): string {
  const v = archiveVerdict;
  if (!v) return '“案子结了。你还想问什么？”';
  const right = c.session.judgeWasRight() === true;
  const accused = v.kind === 'accuse' ? v.target : null;
  let base = '';
  if (v.kind === 'accuse') {
    if (accused === c.cast.indexOf(TOWN.indexOf(prof))) {
      base = right ? '你抓对了。判决书上的名字是我。' : '你抓我？你抓错了。';
    } else {
      base = right ? '你抓了他。镇上的事没完。' : '你抓错了人。真正该抓的，你放走了。';
    }
  } else if (v.kind === 'suspend') {
    base = '你谁也没抓。纸上只写了‘存疑’。';
  } else {
    base = '你把案子压下去了。以后别再问我。';
  }
  const tail = (prof as { postTail?: string }).postTail ?? POST_TAILS[prof.id] ?? '';
  return `“${base}${tail ? ` ${tail}` : ''}”`;
}

function caseVerdictText(c: V2Case): string {
  if (c.status === 'failed') return '超时未结，按存疑归档';
  const v = c.verdict;
  if (!v) return '已结案';
  if (v.kind === 'accuse') return `起诉 ${personName(c, v.target)}`;
  if (v.kind === 'suspend') return '存疑，不予起诉';
  return '压下，改记失踪';
}

function archiveIndexBody(): string {
  const solved = game.cases.filter((c) => c.status === 'solved' || c.status === 'failed');
  if (!solved.length) return '<p class="archive-empty">还没有归档的案子。</p>';
  return `<div class="archive-index-list">${solved.map((c) => {
    const meta = c.session.meta;
    const info = c.status === 'failed' ? game.reopenInfo(c) : null;
    const reopen = c.status === 'failed'
      ? `<div class="reopen-row">${info!.reason
          ? `<span class="reopen-note">${esc(info!.reason)}</span>`
          : `<span class="reopen-cost">超时归档 · 花 ${info!.cost} 小时可重新开启</span><button class="btn btn-seal btn-sm" data-act="reopen-timed" data-id="${c.id}">重新开启</button>`}</div>`
      : '';
    return `<div class="archive-index-item"><button class="archive-index-card" data-act="prior" data-id="${c.id}">
      <span class="archive-index-day">第 ${game.cases.indexOf(c) + 1} 案</span>
      <b>${esc(c.title)}</b>
      <p>${esc(meta.victim)}</p>
      <em>${esc(caseVerdictText(c))}</em>
    </button>${reopen}</div>`;
  }).join('')}</div>`;
}

function priorCaseBody(id: number): string {
  const c = game.cases[id];
  if (!c || !c.verdict) return '<p class="archive-empty">这一案还没有归档。</p>';
  const script = CASE_SCRIPTS[c.id]!;
  const brief = CASE_BRIEFS[script.id]!;
  const cast = c.cast.map((_, p) => person(c, p));
  const section = (title: string, lines: string[]): string =>
    `<section class="brief-section"><h3>${title}</h3>${lines.map((x) => `<p>${annotate(castify(c, x))}</p>`).join('')}</section>`;
  return `<div class="prior-case"><p class="eyebrow">已归档 · ${esc(caseVerdictText(c))}</p>
    <h2>${esc(c.title)}</h2>
    ${caseArt(script.id)}
    <p class="prior-victim">${esc(c.session.meta.victim)}</p>
    <div class="case-brief">${section('案发之前', brief.before)}${section('案发当时', brief.during)}${section('案发之后', brief.after)}</div>
    <h3 class="sec-title">人物生平</h3>
    <div class="cast-grid">${cast.map((p) => `<article class="cast-card"><div class="cast-head">${avatar(p)}<div><h3>${esc(p.name)}</h3><p>${esc(p.role)} · ${p.age} 岁</p></div></div><p class="cast-bio">${annotate(p.bio ?? '')}</p></article>`).join('')}</div>
    <div class="verdict-actions"><button class="btn btn-paper" data-act="archive-index">返回归档列表</button><button class="btn btn-paper" data-act="close">合上</button></div>
  </div>`;
}


function renderArchive(): void {
  hideFieldLayer();
  document.body.classList.remove('modal-open');
  document.documentElement.classList.remove('modal-open');
  const c = game.current;
  if (!archiveEp) return;
  const nextMeta = game.cases[game.activeId + 1] ?? null;
  const hasNext = nextMeta !== null;
  const available = nextMeta !== null && game.day >= nextMeta.startDay;
  const paused = game.pausedStack.length ? game.cases[game.pausedStack[game.pausedStack.length - 1]!] : null;
  const lastDemo = game.isDemo && !hasNext;
  const submitLabel = game.isDemo ? '结束试玩' : hasNext ? '提前交卷' : '交卷';
  const note = paused
    ? `旧案已重新判决归档；「${paused.title}」还在等你。`
    : lastDemo
    ? '试玩的两天到这里。可以回看卷宗，或进入判决之后的人物对话；准备好后点“结束试玩”。'
    : available
      ? '有新案到了，可以现在接；也可以继续留在镇上。'
      : hasNext
        ? '今天能查的已经查完了。可以回看卷宗，或进入判决之后的人物对话；也可以直接等到明天。'
        : '手头的案卷都归档了；可以回看卷宗，或进入判决之后的人物对话；也可以交卷。';
  const actions = `${paused ? `<button class="btn btn-seal" data-act="archive-resume">回到「${esc(paused.title)}」</button>` : available ? `<button class="btn btn-seal" data-act="archive-continue">接案</button>` : ''}<button class="btn btn-paper" data-act="archive-review">回看卷宗</button><button class="btn btn-paper" data-act="archive-index">归档卷宗</button>${paused || lastDemo || !hasNext ? '' : '<button class="btn btn-paper" data-act="archive-wait">等到明天</button>'}<button class="btn btn-paper" data-act="archive-submit">${submitLabel}</button><button class="btn btn-paper" data-act="menu">回到封面</button>`;
  const pct = Math.round((c.deductionRatio ?? 0) * 100);
  app.innerHTML = `<div class="grain"></div><main class="archive-page page-enter">
    ${timeBar()}
    <div class="archive-sheet">
      <div class="archive-stamp">归档</div>
      <p class="eyebrow">卷宗归档 · ${esc(c.title)}</p>
      <h1>${esc(c.title)}</h1>
      ${caseArt(CASE_SCRIPTS[c.id]?.id ?? '')}
      <p class="deduction-review">推演还原程度：<b>${pct}%</b>。${c.deductionCorrect === true ? '时刻、发现地、真凶、手法和物证都与卷宗对上了。' : '至少有一处和卷宗对不上。这一判在纸面上站不住。'}</p>
      <p class="archive-sealed">卷宗已封存。案件原貌、当天真实去向与人物支线，将在全部任期结束后一并展开。</p>
      ${c.postInsight >= 3 ? `<p class="archive-post-note">判决之后记下 ${c.postInsight} 段话；这些话会随卷宗带到下一案，成为一条新线索。</p>` : ''}
      <p class="archive-court">城关镇人民法院 · 案卷 076-041</p>
      <p class="archive-choice-note">${game.isDemo ? '距试玩结束还有' : '距交卷还有'} <b>${durationText(game.timeLeft)}</b>。${note}</p>
      ${archiveWalkNote ? `<p class="archive-walk-note">${annotate(archiveWalkNote)}</p>` : ''}
    </div>
  </main>
  <div class="archive-bar">${actions}</div>`;
  saveProgress();
}
interface SpecialCheck {
  question: string;
  kind: 'loc' | 'person';
  options: number[];
  answer: number;
}

function specialFor(c: V2Case): SpecialCheck | null {
  const k = c.picked.c;
  if (k.M >= 0) {
    return {
      question: '尸体被移动过。哪一处才是第一现场？',
      kind: 'loc',
      options: rotate(Array.from(new Set([k.M, k.scene, (k.M + 1) % LOCS.length])), c.id + 1),
      answer: k.M,
    };
  }
  if (k.confessor >= 0) {
    return {
      question: '两个人抢着认罪。谁在替人顶罪？',
      kind: 'person',
      options: rotate(Array.from(new Set([k.confessor, (k.confessor + 1) % 5, (k.confessor + 2) % 5])), c.id + 1),
      answer: k.confessor,
    };
  }
  if (k.acc >= 0) {
    return {
      question: '凶手不止一个人。谁在替他遮掩？',
      kind: 'person',
      options: rotate(Array.from(new Set([k.acc, (k.acc + 1) % 5, (k.acc + 2) % 5])), c.id + 1),
      answer: k.acc,
    };
  }
  return null;
}


type DeductKey = 'time' | 'scene' | 'special' | 'method' | 'culprit' | 'timeline' | 'evidence';
interface DeductIssue { key: DeductKey; label: string; state: 'missing' | 'wrong'; }
const DEDUCT_LABELS: Record<DeductKey, string> = {
  time: '死亡时刻', scene: '发现地', special: '案件特殊判断', method: '作案方式',
  culprit: '真凶', timeline: '事件顺序', evidence: '物证',
};

function deductionIssues(): DeductIssue[] {
  const c = game.current;
  if (!c) return [];
  const sp = specialFor(c);
  const mq = methodQuiz(c);
  const tl = timelineFor(c);
  syncEvidence(c);
  const keyEv = evidenceDefs(c).find((d) => d.key);
  const out: DeductIssue[] = [];
  const add = (key: DeductKey, state: DeductIssue['state'] | null): void => {
    if (state) out.push({ key, label: DEDUCT_LABELS[key], state });
  };
  add('time', deduction.time === null ? 'missing' : deduction.time !== c.picked.c.t ? 'wrong' : null);
  add('scene', deduction.scene === null ? 'missing' : deduction.scene !== c.picked.c.scene ? 'wrong' : null);
  if (sp) add('special', deduction.special == null ? 'missing' : deduction.special !== sp.answer ? 'wrong' : null);
  if (mq) add('method', deduction.method == null ? 'missing' : deduction.method !== mq.answer ? 'wrong' : null);
  add('culprit', deduction.culprit == null ? 'missing' : deduction.culprit !== c.picked.c.culprit ? 'wrong' : null);
  if (tl.length) {
    const order = deduction.timeline ?? [];
    add('timeline', order.length < tl.length ? 'missing' : order.join(',') !== tl.map((_, i) => i).join(',') ? 'wrong' : null);
  }
  if (keyEv) add('evidence', deduction.evidence == null ? 'missing' : deduction.evidence !== keyEv.id ? 'wrong' : null);
  return out;
}

function deductionErrorText(): string {
  const issues = deductionIssues();
  const missing = issues.filter((i) => i.state === 'missing').map((i) => i.label);
  if (missing.length) return `推演还不成立：还没有选定${missing.join('、')}。`;
  const wrong = issues.filter((i) => i.state === 'wrong').map((i) => i.label);
  if (wrong.length) return `推演不成立：${wrong.join('、')}和卷宗对不上。再核一遍，或者回去补证词。`;
  return '';
}

/** 还原程度：七项中与卷宗对得上的比例（没有特殊判断的案子不把那一项计入分母）。 */
function deductionScoreFor(c: V2Case): { correct: number; total: number; ratio: number } {
  const sp = specialFor(c);
  const mq = methodQuiz(c);
  const tl = timelineFor(c);
  const keyEv = evidenceDefs(c).find((d) => d.key);
  const checks: boolean[] = [
    deduction.time === c.picked.c.t,
    deduction.scene === c.picked.c.scene,
  ];
  if (sp) checks.push(deduction.special === sp.answer);
  if (mq) checks.push(deduction.method === mq.answer);
  checks.push(deduction.culprit === c.picked.c.culprit);
  if (tl.length) checks.push((deduction.timeline ?? []).join(',') === tl.map((_, i) => i).join(','));
  if (keyEv) checks.push(deduction.evidence === keyEv.id);
  const correct = checks.filter(Boolean).length;
  return { correct, total: checks.length, ratio: checks.length ? correct / checks.length : 0 };
}

function askedCount(c: V2Case): number {
  return c.session.claims.filter((x) => x !== null).length;
}

function keyEvidenceGot(c: V2Case): boolean {
  const key = evidenceDefs(c).find((d) => d.key);
  return Boolean(key && c.evidence.includes(key.id));
}

function specialReady(c: V2Case): boolean {
  const sp = specialFor(c);
  if (!sp) return true;
  if (sp.kind === 'loc') return c.evidence.some((id) => evidenceDefs(c).find((d) => d.id === id)?.source.kind === 'M');
  return askedCount(c) >= 3;
}

/** What still has to be investigated before a deduction section is revealed / helpers may speak about it. */
function hintLocked(c: V2Case, key: DeductKey): boolean {
  if (key === 'special') return !specialReady(c);
  if (key === 'culprit') return !keyEvidenceGot(c) || askedCount(c) < 3;
  if (key === 'timeline') return !keyEvidenceGot(c) || c.evidence.length < 2;
  if (key === 'evidence') return !keyEvidenceGot(c);
  return false;
}

function hintNeedText(c: V2Case, key: DeductKey): string {
  if (key === 'special') {
    const sp = specialFor(c);
    if (sp?.kind === 'loc') return '现场证据还不够。先回卷宗看现场、盘查并拿到现场物证；线索够了，这一问才会出现。';
    return `口供还不够。先回卷宗多问几个人（已问 ${askedCount(c)} / 5）；问够三人后，这一问才会出现。`;
  }
  if (key === 'culprit') return `你还没拿到关键物证，或口供问得不够（已问 ${askedCount(c)} / 5，物证 ${c.evidence.length} 件）。先把现场物证和至少三人的说法对上，再来指认真凶。`;
  if (key === 'timeline') return `手里的线索还排不出先后（物证 ${c.evidence.length} 件，已问 ${askedCount(c)} / 5）。先回卷宗拿到关键物证和至少另一件线索、问过人，事件顺序才会展开。`;
  if (key === 'evidence') return '你还没拿到关键物证。回卷宗先看现场、盘查或问人；没探索出来的物证不会出现在推演选项里。';
  return '';
}

function deductionHintTarget(c: V2Case): { issue: DeductIssue | null; locked: boolean; need: string } {
  const issues = deductionIssues();
  if (!issues.length) return { issue: null, locked: false, need: '' };
  const open = issues.find((i) => !hintLocked(c, i.key));
  const target = open ?? issues[0]!;
  const locked = hintLocked(c, target.key);
  return { issue: target, locked, need: locked ? hintNeedText(c, target.key) : '' };
}

function deductionIncompleteText(): string {
  const c = game.current;
  const missing = deductionIssues().filter((i) => i.state === 'missing');
  if (!missing.length || !c) return '';
  const locked = missing.filter((i) => hintLocked(c, i.key)).map((i) => i.label);
  const open = missing.filter((i) => !hintLocked(c, i.key)).map((i) => i.label);
  if (locked.length) {
    return `推演还没有填完：${open.length ? `还没有选定${open.join('、')}；` : ''}${locked.join('、')}还没有解锁——先回卷宗补齐线索。`;
  }
  return `推演还没有填完：还没有选定${open.join('、')}。`;
}

/** Three-step hint for the first unresolved deduction item: 1 = where to look, 2 = narrow down, 3 = answer. */
function deductionHint(issue: DeductIssue, level: number): string {
  const c = game.current!;
  const id = CASE_SCRIPTS[c.id]?.id ?? '';
  const k = c.picked.c;
  const sp = specialFor(c);
  const mq = methodQuiz(c);
  const tl = timelineFor(c);
  const keyEv = evidenceDefs(c).find((d) => d.key);
  const keyEvGot = Boolean(keyEv && c.evidence.includes(keyEv.id));
  const wrongTimes = rotate(Array.from(new Set([k.t, (k.t + 3) % SLOTS.length, (k.t + 7) % SLOTS.length])), c.id + 1)
    .filter((t) => t !== k.t).map((t) => SLOTS[t]);
  if (level <= 1) {
    switch (issue.key) {
      case 'time': return issue.state === 'missing'
        ? '死亡时刻就写在卷宗开头；再对照验尸报告和“案发当时”的描述——毒是什么时候发作的？'
        : '“死亡时刻”和卷宗对不上。回去看验尸报告和“案发当时”：死者是什么时候喝下/遇上的？';
      case 'scene': return issue.state === 'missing'
        ? '发现地就写在卷宗开头“发现地”一栏；看尸体是在哪里被发现的。'
        : '“发现地”和卷宗对不上。回去看卷宗开头写的“发现地”，不要把它和“第一现场”混为一谈。';
      case 'special': return '这一问的答案不在选项里，在卷宗的矛盾里：把几个人的说法和物证摆在一起，看谁在替别人遮掩。';
      case 'method': return `卷宗上写着“本案破法：${CASE_METHODS[id] ?? ''}”。先想清楚这句话对应哪一种作案方式。`;
      case 'culprit': return '真凶不一定是自首的人，也不一定是说话最响的人。把每个人“那晚在哪”的说法和物证逐条对。';
      case 'timeline': return '按卷宗的“案发之前 → 案发当时 → 案发之后”读。四句话已经按时间排好，只差顺序。';
      case 'evidence': return issue.state === 'missing'
        ? keyEvGot
          ? '关键物证就在你拿到的物证里；只有一件能同时解释时刻、现场和真凶。别只看名字，读说明。'
          : '你还没有拿到关键物证。先回卷宗看现场、盘查或问人；没探索出来的东西不会出现在推演里。'
        : '你选的物证和卷宗对不上。只有一件能同时解释时刻、现场和真凶，回去逐条读物证说明。';
    }
  }
  if (level === 2) {
    switch (issue.key) {
      case 'time':
        return `时间选项里只有一个能和验尸报告对上${wrongTimes.length ? `；「${wrongTimes[0]}」是拿来凑数的` : ''}。别按发现尸体的时间选。`;
      case 'scene':
        return `发现地是卷宗上写明的发现尸体之处：「${LOCS[k.scene]}」。它只看卷宗开头“发现地”一栏，不要用推测的地方替换它。`;
      case 'special':
        if (sp?.kind === 'loc') return '尸体被移动过。先确认第一现场，再确认谁在那里；这两件事是连着的。';
        if (k.confessor >= 0) return '两封自首信里只有一封是真的；抄信的人是在替真正动手的人顶罪。';
        if (k.acc >= 0) return '凶手不止一个人；看看谁在口供里替另一个人圆场。';
        return '再看一眼卷宗里的特殊问题。';
      case 'method': {
        const clue: Record<string, string> = {
          well: '粥里没有毒，毒在碗里——想想毒是怎么进到死者嘴里的。',
          moved: '拖痕从别处连到车库，人不是死在车库。',
          two: '先看验尸报告写的死因和脖子上的印子，再对照本案破法。',
          seventh: '先看验尸报告里的死因，再对照“粮表与第七个名字”。',
          cabinet: '肺里没有烟：火烧起来的时候，人已经死了。',
        };
        return clue[id] ?? `再读一遍“本案破法：${CASE_METHODS[id] ?? ''}”，答案就在字面上。`;
      }
      case 'culprit': {
        return '先排除那些说法已经被现场物证推翻、或者案发时根本不在现场的人；真凶在剩下的名字里。';
      }
      case 'timeline':
        return issue.state === 'missing'
          ? `第一条是「${tl[0] ?? ''}」；不要从发现尸体开始。`
          : `第一条是「${tl[0] ?? ''}」，最后一条是「${tl[tl.length - 1] ?? ''}」。先把这两头放对。`;
      case 'evidence':
        if (!keyEvGot) return '关键物证还没拿到。继续回卷宗查现场、问人；它不会凭空出现，我也不会替你说出没查到的答案。';
        return `它和“本案破法：${CASE_METHODS[id] ?? ''}”直接相关；其余几件都解释不了全案。`;
    }
  }
  switch (issue.key) {
    case 'time': return `死亡时刻是「${SLOTS[k.t]}」。`;
    case 'scene': return `发现地是「${LOCS[k.scene]}」。`;
    case 'special': return sp ? `案件特殊判断：${sp.kind === 'loc' ? LOCS[sp.answer] : personName(c, sp.answer)}。` : '';
    case 'method': return `作案方式：${mq?.options[mq.answer] ?? ''}。`;
    case 'culprit': return `真凶是「${personName(c, k.culprit)}」。`;
    case 'timeline': return `顺序是：${tl.map((x, i) => `${i + 1}. ${x}`).join(' → ')}。`;
    case 'evidence':
      if (keyEv && !keyEvGot) return '关键物证还没拿到。回卷宗继续查；拿到后它才会出现在推演的物证选项里。';
      return keyEv ? `关键物证是「${keyEv.name}」——${keyEv.desc}` : '';
  }
  return '';
}


function deductionBody(): string {
  const c = game.current;
  syncEvidence(c);
  const evDefs = evidenceDefs(c);
  const evGot = evDefs.filter((d) => c.evidence.includes(d.id));
  const keyEv = evDefs.find((d) => d.key);
  const correctT = c.picked.c.t;
  const correctL = c.picked.c.scene;
  const times = rotate(Array.from(new Set([correctT, (correctT + 3) % SLOTS.length, (correctT + 7) % SLOTS.length])), c.id + 1);
  const locs = rotate(Array.from(new Set([correctL, (correctL + 2) % LOCS.length, (correctL + 4) % LOCS.length])), c.id + 2);
  const sp = specialFor(c);
  const mq = methodQuiz(c);
  const tl = timelineFor(c);
  const tlOrder = deduction.timeline ?? [];
  const tlShuffled = rotate(tl.map((_, i) => i), c.id + 3);
  const tlReady = !hintLocked(c, 'timeline');
  const spReady = specialReady(c);
  const timelineHtml = tlReady
    ? `<h3>按发生顺序还原</h3><ol class="timeline-list">${tlOrder.map((i, pos) => `<li><span>${pos + 1}</span>${esc(tl[i] ?? '')}</li>`).join('')}${tlOrder.length < tl.length ? '<li class="timeline-empty"><span>?</span>继续点下一条</li>' : ''}</ol><div class="deduct-options timeline-options">${tlShuffled.filter((i) => !tlOrder.includes(i)).map((i) => `<button class="deduct-option" data-act="deduct-timeline" data-v="${i}">${esc(tl[i] ?? '')}</button>`).join('')}</div>${tlOrder.length ? '<button class="choice timeline-reset" data-act="deduct-timeline-reset"><b>重排</b>从头按一遍</button>' : ''}`
    : `<div class="deduct-locked"><h3>事件顺序</h3><p>先后还排不出来。先回卷宗拿到关键物证和至少另一件线索、问过人；线索够了，事件顺序才会展开。</p></div>`;
  const methodHtml = mq ? `<h3>${esc(mq.question)}</h3><div class="deduct-options">${mq.options.map((o, i) => `<button class="deduct-option${deduction.method === i ? ' picked' : ''}" data-act="deduct-method" data-v="${i}">${esc(o)}</button>`).join('')}</div>` : '';
  const culpritOptions = rotate(Array.from({ length: 5 }, (_, p) => p), c.id + 2);
  const culpritHtml = `<h3>你认定谁是真凶？</h3><div class="deduct-options">${culpritOptions.map((p) => `<button class="deduct-option${deduction.culprit === p ? ' picked' : ''}" data-act="deduct-culprit" data-v="${p}">${esc(personName(c, p))}</button>`).join('')}</div>`;
  const evidenceHtml = `<h3>哪一件物证能支持你的判断？</h3><div class="deduct-options">${evGot.length ? rotate(evGot, c.id + 1).map((d) => `<button class="deduct-option${deduction.evidence === d.id ? ' picked' : ''}" data-act="deduct-evidence" data-id="${esc(d.id)}">${esc(d.name)}</button>`).join('') : '<span class="deduct-note">还没有物证。先盘查现场或问人。</span>'}</div>`;
  const specialHtml = sp
    ? spReady
      ? `<h3>${esc(sp.question)}</h3><div class="deduct-options">${sp.options.map((v) => `<button class="deduct-option${deduction.special === v ? ' picked' : ''}" data-act="deduct-special" data-v="${v}">${esc(sp.kind === 'loc' ? (LOCS[v] ?? '') : personName(c, v))}</button>`).join('')}</div>`
      : `<div class="deduct-locked"><h3>案件特殊判断</h3><p>案件里还有一层关系没有理清。先回卷宗补查现场或问人口供；线索够了，这一问才会出现。</p></div>`
    : '';
  const issues = deductionIssues();
  const hintInfo = deductionHintTarget(c);
  const firstIssue = hintInfo.issue;
  const rawHint = firstIssue && deduction.hintTarget === firstIssue.key ? (deduction.hintLevel ?? 0) : 0;
  const hintBlockedSeen = rawHint === -1 && hintInfo.locked;
  const activeHint = Math.max(0, Math.min(3, rawHint));
  const hintAtMax = activeHint >= 3 && !hintBlockedSeen;
  const hintButtonText = !firstIssue ? '' : hintAtMax
    ? `这一类提示已给到最明白；先改对「${firstIssue.label}」`
    : hintInfo.locked ? '线索还不够：先回卷宗补齐（不花时间）'
    : activeHint === 0 ? '卡住了？看一条提示（不花时间）' : `再给一点提示（${activeHint + 1}/3）`;
  const hintDisabled = hintAtMax ? ' disabled' : '';
  const hintHtml = issues.length && firstIssue
    ? `<div class="deduct-hint-bar"><button class="choice deduct-hint-trigger" data-act="deduct-hint"${hintDisabled}><b>?</b>${esc(hintButtonText)}</button><span class="deduct-hint-meta">先指回卷宗 · 再排除 · 最后才直接核对；没查到的部分不会给答案；不花时间</span></div>${hintBlockedSeen ? `<div class="deduct-hint locked" role="note"><p class="deduct-hint-title">线索还不够 · ${esc(firstIssue.label)}</p><p>${esc(hintInfo.need)}</p></div>` : activeHint > 0 ? `<div class="deduct-hint" role="note"><p class="deduct-hint-title">提示 ${activeHint} / 3 · ${esc(firstIssue.label)}</p><p>${esc(deductionHint(firstIssue, activeHint))}</p></div>` : ''}`
    : '';
  const allSelected = deductionIncompleteText() === '';
  const readyNote = allSelected
    ? `<p class="deduct-ready-note">所有项目都已选定。敲定后即归档，不能修改；还原程度越高，判决后深究案件的时间越短。</p>`
    : '';
  return `<div class="deduct-modal"><h2>先把案发定下来</h2>
    <p class="deduct-lede">卷宗上的字是别人写的。写判决之前，先把你认定的时刻、发现地、经过和真凶定下来。推演只能敲定一次，敲定后这一案立刻归档，不能再改。</p>
    ${deductionError ? `<p class="deduct-error" role="alert">${esc(deductionError)}</p>` : ''}
    ${hintHtml}
    ${readyNote}
    <h3>死亡时刻</h3>
    <div class="deduct-options">${times.map((t) => `<button class="deduct-option${deduction.time === t ? ' picked' : ''}" data-act="deduct-time" data-v="${t}">${esc(SLOTS[t] ?? '')}</button>`).join('')}</div>
    <h3>发现地</h3>
    <div class="deduct-options">${locs.map((l) => `<button class="deduct-option${deduction.scene === l ? ' picked' : ''}" data-act="deduct-scene" data-v="${l}">${esc(LOCS[l] ?? '')}</button>`).join('')}</div>
    ${specialHtml}
    ${methodHtml}
    ${culpritHtml}
    ${timelineHtml}
    ${evidenceHtml}
    <div class="choices"><button class="choice" data-act="deduct-go"><b>定</b>敲定推演，写判决书。<small>敲定后不能修改；这一案随后归档</small></button>${issues.length ? `<button class="choice" data-act="deduct-hint"${hintDisabled}><b>?</b>${esc(hintButtonText)}</button>` : ''}<button class="choice" data-act="close"><b>退</b>先回卷宗。</button></div></div>`;
}


function verdictBody(): string {
  const c = game.current;
  const d = verdictDraft;
  if (!d.kind) {
    return `<div class="verdict-modal"><p class="eyebrow">判决</p><h2 class="verdict-title">怎么结这一案？</h2>
      <div class="verdict-writing"><p>推演已经敲定，不能再改。现在只决定怎么结这一案；确认后立刻归档。</p><p>起诉要指人；存疑不指人；压下改记失踪。</p></div>
      <div class="verdict-options">
        <button class="choice" data-act="verdict-kind" data-kind="accuse"><b>诉</b>起诉一个人<small>进入下一步，选人，再确认</small></button>
        <button class="choice" data-act="verdict-kind" data-kind="suspend"><b>疑</b>存疑，不予起诉<small>写进卷宗，但不指认</small></button>
        <button class="choice" data-act="verdict-kind" data-kind="bury"><b>压</b>压下，改记失踪<small>把案子留在柜子里</small></button>
      </div>
      <div class="verdict-actions"><button class="btn btn-paper" data-act="close">先合上判决书</button></div></div>`;
  }
  if (d.kind === 'accuse') {
    const target = d.target !== null ? personName(c, d.target) : '';
    return `<div class="verdict-modal"><p class="eyebrow">起诉</p><h2 class="verdict-title">起诉谁？</h2>
      <div class="verdict-writing"><p>名字一旦写进判决书，就会归进柜子。先选人，再确认。</p><p class="verdict-summary">${target ? `你将起诉：<b>${esc(target)}</b>` : '还没有选人。'}</p></div>
      <div class="verdict-people">${Array.from({length:5},(_,p)=>`<button class="choice verdict-choice ${d.target === p ? 'selected' : ''}" data-act="verdict-target" data-p="${p}" ${deduction.culprit !== null && deduction.culprit !== undefined && p !== deduction.culprit ? 'disabled' : ''}><span class="verdict-name">${esc(personName(c,p))}</span><small>${esc(person(c,p).role)}${c.session.refutation(p) ? ' · 证伪' : ''}</small></button>`).join('')}</div>
      <div class="verdict-actions"><button class="btn btn-seal" data-act="verdict-confirm" ${d.target === null ? 'disabled' : ''}>确认起诉</button><button class="btn btn-paper" data-act="verdict-back">返回</button></div></div>`;
  }
  return `<div class="verdict-modal"><p class="eyebrow">${d.kind === 'suspend' ? '存疑' : '压下'}</p><h2 class="verdict-title">确认这样结案？</h2>
    <div class="verdict-writing"><p>${d.kind === 'suspend' ? '不指认任何人，把“存疑”写进卷宗。' : '把案子压下，改记为失踪。'}</p></div>
    <div class="verdict-actions"><button class="btn btn-seal" data-act="verdict-confirm">确认结案</button><button class="btn btn-paper" data-act="verdict-back">返回</button></div></div>`;
}

function achievementsBody(): string {
  const ids = achievementIds();
  return `<div class="ach-grid">${visibleAch().map((a)=>{
    const got = ids.has(a.id);
    return `<div class="ach ${got?'got':''}"><span class="ach-mark">${got?'✓':'?'}</span><div><b>${esc(a.hidden && !got ? '隐藏' : a.title)}</b><p>${esc(a.hidden && !got ? '继续查。' : a.desc)}</p></div></div>`;
  }).join('')}</div>`;
}

/** Ending story: key names and reveal phrases are marked red; no separate side-story pages. */
function storyHighlight(text: string, c: V2Case): string {
  let out = esc(castify(c, text));
  const terms = new Set<string>();
  for (const p of [c.picked.c.culprit, c.picked.c.acc, c.picked.c.confessor, c.picked.c.z]) {
    if (p >= 0) terms.add(personName(c, p));
  }
  const victim = c.session.meta.victim.split(/[，,]/)[0];
  if (victim) terms.add(victim);
  for (const t of ['真凶', '凶手', '顶罪', '替罪', '遮掩', '最后一页', '第七个名字', '被送出了镇', '没有死', '乌头碱', '改了年龄', '顶替', '动了手']) terms.add(t);
  const found: string[] = [];
  for (const term of [...terms].sort((a, b) => b.length - a.length)) {
    if (!term || !out.includes(term)) continue;
    const token = `\u0000${found.length}\u0000`;
    out = out.split(term).join(token);
    found.push(term);
  }
  return out.replace(/\u0000(\d+)\u0000/g, (_, n) => `<strong class="story-red">${found[Number(n)]}</strong>`);
}

function endingStoryHtml(): string {
  const days = game.cases.map((c, i) => {
    const ep = c.epilogue;
    const scriptId = CASE_SCRIPTS[c.id]?.id ?? '';
    const recon = CASE_RECON[scriptId] ?? [];
    const statusText = c.status === 'solved' ? caseVerdictText(c) : c.status === 'failed' ? '超时归档' : '未结';
    const ruling = (ep?.ruling ?? []).map((x) => x.replace(/你/g, '法官'));
    const aftermath = (ep?.aftermath ?? []).map((x) => x.replace(/你/g, '法官'));
    const truth = ep?.truth ?? [];
    const sides = c.cast.map((_, p) => {
      const prof = person(c, p);
      const arc = prof.arcs?.[c.id];
      return arc ? `<p class="story-side"><b>${esc(prof.name)}</b>${storyHighlight(arc, c)}</p>` : '';
    }).filter(Boolean).join('');
    return `<article class="story-day">
      <div class="story-day-head"><span class="story-day-no">第 ${i + 1} 天</span><h3>${esc(c.title)}</h3><em>${esc(statusText)}</em></div>
      <div class="story-text">
        ${ruling.map((x) => `<p class="story-court">${storyHighlight(x, c)}</p>`).join('')}
        ${recon.map((x) => `<p>${storyHighlight(x, c)}</p>`).join('')}
        ${truth.map((x) => `<p>${storyHighlight(x, c)}</p>`).join('')}
        ${!ep ? '<p class="story-unfinished">这一案没有走到判决；卷宗里只留下了半页记录。</p>' : ''}
        ${aftermath.map((x) => `<p class="story-wave">${storyHighlight(x, c)}</p>`).join('')}
        ${sides ? `<p class="story-side-lead">卷宗之外，人也各自走到了这一天——</p>${sides}` : ''}
      </div>
    </article>`;
  }).join('');
  const label = game.isDemo ? '两天' : '六天';
  return `<section class="ending-story" aria-label="完整剧情">
    <div class="story-head"><p class="eyebrow">完整剧情</p><h2>${label} · 全部卷宗与人物支线</h2><p class="story-lede">案件原貌、当天真实去向、余波与人物支线，在此一并收束。关键人名与事实已标红。</p></div>
    ${days}
  </section>`;
}

function endingReviewHtml(): string {
  const n = game.cases.length;
  const solved = game.cases.filter((c) => c.status === 'solved');
  const failed = game.cases.filter((c) => c.status === 'failed');
  const right = solved.filter((c) => c.session.judgeWasRight() === true).length;
  const deduced = solved.filter((c) => c.deductionCorrect === true).length;
  const used = Math.max(0, game.totalDays * 10 - game.timeLeft);
  const hints = game.cases.reduce((sum, c) => sum + (c.hintUses ?? 0), 0);
  const labels: Record<string, string> = {
    truth: '石场线 · 真相',
    order: '铁面 · 全部判对',
    mixed: '混杂 · 有几份不对',
    unfinished: '未竟 · 卷宗没交齐',
    empty: '空白 · 一本未结',
    death: '未能走出',
    demo: '试玩结束',
  };
  const rows = game.cases.map((c, i) => {
    const done = c.status === 'solved' || c.status === 'failed';
    const ok = c.status === 'solved' && c.session.judgeWasRight() === true;
    const tag = c.status === 'solved' ? (ok ? '判对' : '错判') : c.status === 'failed' ? '超时' : '未结';
    const tone = ok ? 'ok' : c.status === 'solved' ? 'bad' : 'none';
    const verdict = c.status === 'failed' ? '超时未结，按存疑归档' : c.verdict ? caseVerdictText(c) : '尚未判决';
    const ratioPct = c.deductionRatio !== undefined ? Math.round(c.deductionRatio * 100) : null;
    const deduction = ratioPct !== null ? `推演还原 ${ratioPct}%` : c.deductionCorrect === true ? '推演成立' : c.deductionCorrect === false ? '推演不成立' : '未写推演';
    const hint = c.hintUses ? ` · 提示 ${c.hintUses} 次` : '';
    return `<div class="review-row ${done ? '' : 'unfinished'}">
      <span class="review-no">第 ${i + 1} 案</span>
      <div class="review-main"><b>${esc(c.title)}</b><small>${esc(verdict)}</small></div>
      <span class="review-tag ${tone}">${tag}</span>
      <span class="review-sub">${esc(c.status === 'failed' ? '未写推演' : deduction)} · 阅卷 ${c.timeSpent} 小时${hint}</span>
    </div>`;
  }).join('');
  let note = '';
  if (game.ending === 'truth') note = '每一份判决都站得住，所有卷宗连成了一条线。井台边的人终于等到了把话说完的那一天。';
  else if (game.ending === 'order') note = '判决都对了，但旧案的线还没接上。柜子第三层仍有一页没有翻开。';
  else if (game.ending === 'mixed') note = '有几份判决站得住，也有几份写错了名字。卷宗已经交上去，来不及改了。';
  else if (game.ending === 'unfinished') note = `还有 ${n - solved.length - failed.length} 本案卷没有结，${failed.length ? `另有 ${failed.length} 案超时。` : ''}你知道“以后”是什么意思。`;
  else if (game.ending === 'empty') note = '这些天里，你没有写下任何一份判决。';
  else if (game.ending === 'death') note = '你倒在城关镇。卷宗还在柜子里，没有人来收。';
  else if (game.ending === 'demo') note = '试玩两天到此结束。完整版还有更多卷宗，以及判决之后的人物追问。';
  return `<section class="ending-review" aria-label="结案复盘">
    <div class="review-head"><p class="eyebrow">结案复盘</p><h2>${esc(labels[game.ending ?? ''] ?? '结局')}</h2></div>
    <div class="review-metrics">
      <div><b>${right}<span> / ${n}</span></b><small>判决站得住</small></div>
      <div><b>${deduced}<span> / ${n}</span></b><small>推演成立</small></div>
      <div><b>${solved.length}<span> / ${n}</span></b><small>已结案</small></div>
      <div><b>${esc(durationText(used))}</b><small>已用时间</small></div>
      <div><b>${hints}<span> 次</span></b><small>推演提示</small></div>
    </div>
    <div class="review-list">${rows}</div>
    <p class="review-note">${esc(note)}</p>
  </section>`;
}

function renderEnding(): void {
  pendingPostAdvance = null;
  hideFieldLayer();
  modal = null;
  modalWasOpen = false;
  document.body.classList.remove('modal-open');
  document.documentElement.classList.remove('modal-open');
  const savedSlots = record?.slots;
  const prevRecord = record;
  const nextRecord = game.record() as unknown as NonNullable<typeof record>;
  nextRecord.achievements = [...new Set([...(prevRecord?.achievements ?? []), ...(nextRecord.achievements ?? [])])];
  nextRecord.endings = [...new Set([...(prevRecord?.endings ?? []), ...(nextRecord.endings ?? [])])];
  nextRecord.loop = Math.max(prevRecord?.loop ?? 1, nextRecord.loop ?? 1);
  nextRecord.slots = savedSlots;
  record = nextRecord;
  record.run = undefined;
  persistRecord();
  const lines = game.endingLines.length ? game.endingLines : ['六天到了。'];
  app.innerHTML = `<div class="grain"></div><main class="ending-page page-enter"><p class="eyebrow">一九七六 · 城关镇</p><h1>${game.isDemo ? '试玩结束' : '卷宗合上'}</h1><div class="ending-lines">${lines.map((l)=>`<p>${esc(l)}</p>`).join('')}</div>
    <div class="ending-stats"><span>完成 ${game.cases.filter(c=>c.status==='solved').length} / ${game.cases.length}</span><span>成就 ${achievedCount()} / ${visibleAch().length}</span></div>
    ${endingReviewHtml()}
    ${endingStoryHtml()}
    <div class="menu-actions"><button class="btn btn-seal" data-act="menu">回到封面</button><button class="btn btn-paper" data-act="ng">${game.isDemo ? '再玩一次' : '二周目'}</button></div></main>`;
}

async function startNew(loop = 1): Promise<void> {
  pendingPostAdvance = null;
  game = new V2Game(loop, GAME_DAYS, GAME_CASES, QUERY.has('test'));
  for (const id of record?.achievements ?? []) game.achievements.add(id);
  reviewMode = false;
  postMode = false;
  postAsked = [];
  postTurns = {};
  deduction = { time: null, scene: null };
  deductionError = '';
  sideFree = false;
  bystanderWho = '';
  advocateTurns = [];
  screen = 'prologue';
  modal = null;
  introSeenThisSession = new Set();
  musicTrack('menu');
  renderPrologue();
}

function renderPrologue(): void {
  screen = 'prologue';
  hideFieldLayer();
  document.body.classList.remove('modal-open');
  document.documentElement.classList.remove('modal-open');
  app.innerHTML = `
    <div class="grain"></div>
    <main class="prologue-page page-enter">
      <p class="eyebrow">一九七六 · 地区法院 · 城关镇</p>
      <div class="prologue-seal">任</div>
      <h1 class="prologue-title">你到了城关镇</h1>
      <div class="prologue-body">
        <p>你是地区法院派来的调查法官。来之前，上级只说了三句话：城关镇积案多，地方上不太平，${DEMO ? '这次先试任两天' : '任期六天'}。</p>
        <p>你下了长途车，沿着河走。法院在供销社斜对面，三间平房，一间审案，一间放卷宗，最里面那间是你的。窗台上有一盆枯了的文竹。</p>
        <p>你还没坐稳，井台边就围了人。有人死了。</p>
        <p>你不知道这个镇子十二年前发生过什么，也不知道井台、石场、法院后院那只柜子之间有什么关系。你只知道，${DEMO ? '两天' : '六天'}之后你要交上去的，不只是几本案卷。</p>
        ${DEMO ? '<p class="ng-line">这是《证词》的试玩版：开放前两天、前两案。完整版会继续到第六天。</p>' : ''}
        ${game.loop > 1 ? '<p class="ng-line">门口有人看了你很久，说：我看你好眼熟，是不是在哪见过你？</p>' : ''}
      </div>
      <div class="prologue-links">
        <button class="link" data-act="lore" data-id="town">城关镇</button>
        <button class="link" data-act="lore" data-id="quarry">十二年前的石场</button>
        <button class="link" data-act="lore" data-id="court">前任书记员</button>
      </div>
      <button class="btn btn-seal btn-lg" data-act="prologue-go">走进法院</button>
<p class="prologue-foot">${game.loop > 1 ? '二周目 · ' : ''}第一天 · 你只有${DEMO ? '两' : '六'}天</p>
    </main>`;
}

function openIntro(id: number): void {
  const c = game.cases[id]!;
  c.introSeen = true;
  introSeenThisSession.add(id);
  game.activeId = id;
  openModal({ kind: 'intro', id });
}

function musicTrack(kind: 'case' | 'night' | 'menu'): void {
  const src = `assets/music-${kind}.mp3`;
  if (!music) {
    music = new Audio(src);
    music.loop = true;
    music.volume = settings.volume;
    if (musicOn && !appInBackground) music.play().catch(()=>{});
    return;
  }
  if (music.src.endsWith(src)) {
    if (musicOn && !appInBackground && music.paused) music.play().catch(()=>{});
    return;
  }
  const old = music;
  const next = new Audio(src);
  next.loop = true;
  next.volume = 0;
  music = next;
  if (!musicOn || appInBackground) return;
  next.play().catch(()=>{});
  let t = 0;
  const timer = window.setInterval(() => {
    t += 1;
    const k = Math.min(1, t / 12);
    old.volume = Math.max(0, 0.24 * (1 - k));
    next.volume = Math.min(0.24, 0.24 * k);
    if (k >= 1) {
      window.clearInterval(timer);
      old.pause();
    }
  }, 38);
}

function initGlossaryTip(): void {
  const tip = document.createElement('div');
  tip.className = 'glossary-tip';
  tip.setAttribute('role', 'tooltip');
  document.body.appendChild(tip);
  let current: HTMLElement | null = null;

  const hide = (): void => {
    current = null;
    tip.classList.remove('show');
  };

  const show = (el: HTMLElement): void => {
    const text = el.dataset.tip;
    if (!text) return;
    current = el;
    tip.textContent = text;
    tip.classList.add('show');
    tip.style.visibility = 'hidden';
    const r = el.getBoundingClientRect();
    const tw = tip.offsetWidth;
    const th = tip.offsetHeight;
    let left = r.left + r.width / 2 - tw / 2;
    left = Math.max(10, Math.min(window.innerWidth - tw - 10, left));
    let top = r.top - th - 9;
    if (top < 40) top = r.bottom + 9;
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
    tip.style.visibility = 'visible';
  };

  document.addEventListener('mouseover', (event) => {
    const el = (event.target as HTMLElement).closest<HTMLElement>('.term');
    if (el) show(el);
  });
  document.addEventListener('mouseout', (event) => {
    const el = (event.target as HTMLElement).closest<HTMLElement>('.term');
    if (!el) return;
    const next = event.relatedTarget as Node | null;
    if (!next || !el.contains(next)) hide();
  });
  document.addEventListener('focusin', (event) => {
    const el = (event.target as HTMLElement).closest<HTMLElement>('.term');
    if (el) show(el);
  });
  document.addEventListener('focusout', () => hide());
  document.addEventListener('pointerdown', (event) => {
    const el = (event.target as HTMLElement).closest<HTMLElement>('.term');
    if (el) show(el);
    else if (current) hide();
  });
  window.addEventListener('resize', hide);
}

async function boot(): Promise<void> {
  try {
    if (window.v2Record && !testMode) record = (await window.v2Record.load()) as unknown as typeof record;
    else if (!testMode) {
      const raw = localStorage.getItem('testimony.v2.record');
      if (raw) record = JSON.parse(raw);
    }
  } catch { record = null; }
  if (record?.achievements) for (const id of record.achievements) game.achievements.add(id);
  applySettings();
  for (const f of DEMO ? ['case-well.png', 'case-moved.png', 'menu-town.png'] : ['case-well.png', 'case-moved.png', 'case-two.png', 'case-seventh.png', 'case-cabinet.png', 'case-lastpage.png', 'menu-town.png']) {
    const img = new Image();
    img.src = `assets/art3d/${f}`;
  }
  menu();
  window.__v2Booted = true;
}

document.addEventListener('keydown', (ev) => {
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
  if (ev.key === 'Escape') {
    if (modal) { closeModalAndResume(); return; }
    if (drawerOpen) { setDrawer(false); return; }
    return;
  }
  if (modal || game.over) return;
  const target = ev.target as HTMLElement | null;
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
  const key = ev.key.toLowerCase();
  if (key === 'm') { toggleMusic(); return; }
  if (drawerOpen) {
    if (key === 'd') setDrawer(false);
    return;
  }
  if (ev.key === '?') { openModal({ kind: 'help' }); return; }
  if (screen !== 'case' || postMode || reviewMode || !game.current) return;
  if (key === 'd') { setDrawer(true); return; }
  if (key === 'v' && game.current.status === 'active') {
    if (game.current.deductionCommitted) {
      openModal({ kind: 'verdict' });
    } else {
      deductionError = '';
      verdictDraft = { kind: null, target: null };
      openModal({ kind: 'deduction' });
    }
  }
});

document.addEventListener('click', async (ev) => {
  const el = (ev.target as Element).closest<HTMLElement>('[data-act]');
  if (!el) return;
  const act = el.dataset.act!;
  const c = game.current;
  if (act === 'continue') {
    if (record?.run) {
      try { restoreRun(record.run); } catch { record.run = undefined; menu(); }
    }
    return;
  }
  if (act === 'new') { await startNew(1); return; }
  if (act === 'prologue-go') {
    musicTrack('case');
    if (FIELD_UI) { void fieldEnter(0); return; }
    screen='case'; openIntro(0); return;
  }
  if (act === 'ng') { await startNew((record?.loop ?? 1) + 1); game.achievements.add('loop2'); syncRecordMeta(); return; }
  if (act === 'menu') { screen='menu'; modal=null; game.over=false; musicTrack('menu'); menu(); return; }
  if (act === 'board') { modal=null; board(); return; }
  if (act === 'open') { const id=Number(el.dataset.id); game.activeId=id; drawerOpen=false; const cc=game.cases[id]!; if (FIELD_UI) { void fieldEnter(cc.introSeen ? undefined : id); return; } if (!cc.introSeen) openIntro(id); else { modal=null; casePage(); } return; }
  if (act === 'field-return') { void fieldEnter(); return; }
  if (act === 'archive') { const id=Number(el.dataset.id); game.archive(game.cases[id]!); if (game.over) { renderEnding(); return; } modal=null; board(); return; }
  if (act === 'reopen') { const id=Number(el.dataset.id); game.reopen(game.cases[id]!); board(); return; }
  if (act === 'submit') { game.submit(); renderEnding(); return; }
  if (act === 'wait') {
    if (screen === 'case' && !postMode && !reviewMode && game.current?.status === 'active') {
      openModal({ kind: 'confirm', action: 'wait' });
      return;
    }
    performWait();
    return;
  }
  if (act === 'intro-close') {
    modal = null;
    drawerOpen = false;
    game.tutorial = game.day === 1 && game.cases[0]!.status === 'active';
    game.tutorialStep = game.tutorial ? 0 : 4;
    if (screen === 'field') { if (game.pending.length) { openModal({kind:'event'}); return; } render(); window.scrollTo(0, 0); return; }
    if (game.pending.length) { openModal({kind:'event'}); return; }
    casePage();
    window.scrollTo(0, 0);
    return;
  }
  if (act === 'intro') { openModal({kind:'intro', id:game.activeId}); return; }
  if (act === 'lore') { openModal({kind:'lore', id:el.dataset.id!}); return; }
  if (act === 'lore-menu') { openModal({kind:'lore', id:'town'}); return; }
  if (act === 'close') { closeModalAndResume(); return; }
  if (act === 'help') { openModal({kind:'help'}); return; }
  if (act === 'ach') { openModal({kind:'ach'}); return; }
  if (act === 'music') { toggleMusic(); return; }
  if (act === 'drawer-toggle') { setDrawer(!drawerOpen); return; }
  if (act === 'drawer-close') { setDrawer(false); return; }
  if (act === 'talk') { const p = Number(el.dataset.p); game.ensureTalk(c, p); openModal({kind:'talk', p}); return; }
  if (act === 'town') { openModal({kind:'town'}); return; }
  if (act === 'place') { placeLines=[]; openModal({kind:'place', L:Number(el.dataset.l)}); return; }
  if (act === 'place-flavor') {
    const L = Number(el.dataset.l);
    if (c.looked.includes(L)) return;
    c.looked.push(L);
    placeLines = PLACE_DETAILS[L] ?? PLACE_DETAILS[0]!;
    openModal({kind:'place', L:Number(el.dataset.l)});
    return;
  }
  if (act === 'survey-go') {
    const L = Number(el.dataset.l);
    const cc = game.current;
    game.survey(cc, L);
    if (game.over) { renderEnding(); return; }
    if (game.pending.length) { openModal({kind:'event'}); return; }
    placeLines = [];
    openModal({kind:'place', L});
    return;
  }
  if (act === 'flavor') {
    const p = Number(el.dataset.p);
    const prof = person(c, p);
    if (!game.talkAround(c, p)) return;
    game.ensureTalk(c, p);
    game.addTurn(c, p, 'you', '镇上今年收成不太好。你家里还好吧？最近在忙什么？');
    game.addTurn(c, p, 'them', quoteText(prof.tell ?? '“我没什么可说的。”'));
    if (game.over) { renderEnding(); return; }
    openModal({kind:'talk', p});
    if (game.pending.length) openModal({kind:'event'});
    return;
  }
  if (act === 'advocate') {
    openModal({ kind: 'advocate' });
    return;
  }
  if (act === 'advocate-ask') {
    const a = game.advocateFor(c);
    if (!a) return;
    const direct = el.dataset.direct === '1';
    const key = direct ? '1' : '0';
    if (c.advocateAsked.includes(key)) return;
    c.advocateAsked.push(key);
    const answer = game.askAdvocate(c, a, direct);
    advocateTurns.push({ who: 'you', text: direct ? '你是在替谁遮掩？' : '你慢慢说，我听着。' });
    advocateTurns.push({ who: 'them', text: answer });
    if (game.over) { renderEnding(); return; }
    openModal({ kind: 'advocate' });
    if (game.pending.length) openModal({ kind: 'event' });
    return;
  }
  if (act === 'town-side') {
    if (!game.current) return;
    sideFree = true;
    bystanderWho = el.dataset.id!;
    openModal({ kind: 'bystander', b: bystanderWho });
    return;
  }
  if (act === 'bystander') {
    sideFree = false;
    const id = el.dataset.b!;
    bystanderWho = id;
    openModal({kind:'bystander', b: id});
    return;
  }
  if (act === 'bystander-ask') {
    const b = TOWN.find((p) => p.id === el.dataset.b) ?? TOWN[0]!;
    const direct = el.dataset.direct === '1';
    const key = `${b.id}:${direct ? 1 : 0}`;
    if (c.bystanderAsked.includes(key)) return;
    const result = game.askBystander(c, b, direct, sideFree);
    c.bystanderAsked.push(key);
    const q = direct ? '案子里的人最近是不是不对劲？' : '镇上今年收成不太好。你家里还好吧？最近在忙什么？';
    c.bystanderDialogue[b.id] = [...(c.bystanderDialogue[b.id] ?? []), { q, a: result.text }];
    if (game.over) { renderEnding(); return; }
    openModal({kind:'bystander', b: b.id});
    if (game.pending.length) openModal({kind:'event'});
    return;
  }
  if (act === 'ask') {
    const p=Number(el.dataset.p);
    if (!game.ask(c,p)) return;
    const prof = person(c, p);
    game.ensureTalk(c, p);
    game.addTurn(c, p, 'you', '那天夜里，你在哪？');
    game.addTurn(c, p, 'them', `“${LOCS[c.session.claims[p]!]}。${prof.answer ?? ''}”`);
    musicTrack('case');
    openModal({kind:'talk',p});
    if (game.pending.length) openModal({kind:'event'});
    else if (game.over) renderEnding();
    return;
  }
  if (act === 'survey') {
    const L=Number(el.dataset.l);
    game.survey(c,L);
    maybeEvent();
    if(!game.over) casePage();
    return;
  }
  if (act === 'detail') {
    const p = Number(el.dataset.p);
    const prof = person(c, p);
    const steps = [
      prof.detailQuestion && prof.detail ? { q: prof.detailQuestion, a: prof.detail } : null,
      prof.detail2Question && prof.detail2 ? { q: prof.detail2Question, a: prof.detail2 } : null,
      prof.detail3Question && prof.detail3 ? { q: prof.detail3Question, a: prof.detail3 } : null,
    ].filter((x): x is { q: string; a: string } => x !== null);
    const step = c.detailStage[p] ?? 0;
    const item = steps[step];
    if (!c.flavored.includes(p) || !item) return;
    c.detailStage[p] = step + 1;
    game.ensureTalk(c, p);
    game.addTurn(c, p, 'you', item.q);
    game.addTurn(c, p, 'them', item.a);
    openModal({kind:'talk', p});
    return;
  }
  if (act === 'why') {
    const p = Number(el.dataset.p);
    if (!c.flavored.includes(p) || c.whyAsked.includes(p)) return;
    c.whyAsked.push(p);
    const prof = person(c, p);
    game.ensureTalk(c, p);
    game.addTurn(c, p, 'you', prof.whyQuestion ?? '为什么？');
    game.addTurn(c, p, 'them', prof.why ?? '“有些事，说不清。”');
    openModal({kind:'talk', p});
    return;
  }
  if (act === 'why-other') {
    const p = Number(el.dataset.p);
    const target = person(c, p);
    const wi = c.cast.findIndex((_, slot) => slot !== p);
    if (wi < 0 || !target.secondhand || c.secondhandAsked.includes(p)) return;
    const witness = person(c, wi);
    c.secondhandAsked.push(p);
    game.ensureTalk(c, wi);
    game.addTurn(c, wi, 'you', target.secondhandQuestion || `${target.name}为什么不肯说？`);
    game.addTurn(c, wi, 'them', target.secondhand);
    openModal({ kind: 'talk', p: wi });
    return;
  }
  if (act === 'follow') {
    const p=Number(el.dataset.p); const prof=person(c,p);
    if (c.followed.includes(p)) return;
    c.followed.push(p);
    game.ensureTalk(c,p);
    game.addTurn(c,p,'you','那晚你还看见谁？');
    game.addTurn(c,p,'them',prof.follow ?? '“我什么也没看见。”');
    openModal({kind:'talk',p});
    return;
  }
  if (act === 'confront') {
    const p = Number(el.dataset.p);
    if (c.confronted.includes(p)) return;
    c.confronted.push(p);
    const prof = person(c, p);
    const ref = c.session.refutation(p);
    const claimLoc = c.session.claims[p] !== null ? LOCS[c.session.claims[p]!] : '他说的那个地方';
    game.ensureTalk(c, p);
    game.addTurn(c, p, 'you', '你的说法和盘查名单对不上。');
    game.addTurn(c, p, 'them', prof.pressure ?? '“……”');
    const knowsConfront = c.whyAsked.includes(p) || (c.detailStage[p] ?? 0) >= 3;
    const confrontLine = knowsConfront && prof.confrontKnown ? prof.confrontKnown : (prof.confront ?? '你信名单，就别信我。');
    game.addTurn(c, p, 'them', confrontLine);
    game.addTurn(c, p, 'stage', ref
      ? ref.kind === 'elsewhere'
        ? `盘查：${LOCS[ref.loc]}的名单里有他，${claimLoc}没有。`
        : `盘查：${claimLoc}的名单里没有他。`
      : '盘查：他先前的说法不成立。');
    openModal({kind:'talk',p});
    return;
  }
  if (act === 'examine') {
    const p = c.session.meta.confession?.who ?? 0;
    game.ensureTalk(c,p);
    game.addTurn(c,p,'you','我想核对你的自首。');
    for (const line of game.examine(c)) game.addTurn(c,p,'stage',line);
    openModal({kind:'talk',p});
    return;
  }
  if (act === 'verdict') {
    if (game.current?.deductionCommitted) {
      openModal({ kind: 'verdict' });
      return;
    }
    deductionError = '';
    verdictDraft = { kind: null, target: null };
    openModal({ kind: 'deduction' });
    return;
  }
  if (act === 'deduct-time') { deductionError = ''; deduction.time = Number(el.dataset.v); openModal({kind:'deduction'}); return; }
  if (act === 'deduct-scene') { deductionError = ''; deduction.scene = Number(el.dataset.v); openModal({kind:'deduction'}); return; }
  if (act === 'deduct-special') { deductionError = ''; deduction.special = Number(el.dataset.v); openModal({kind:'deduction'}); return; }
  if (act === 'deduct-evidence') { deductionError = ''; deduction.evidence = el.dataset.id ?? null; openModal({kind:'deduction'}); return; }
  if (act === 'deduct-method') { deductionError = ''; deduction.method = Number(el.dataset.v); openModal({kind:'deduction'}); return; }
  if (act === 'deduct-timeline') { const v = Number(el.dataset.v); if (!(deduction.timeline ?? []).includes(v)) deduction.timeline = [...(deduction.timeline ?? []), v]; deductionError = ''; openModal({kind:'deduction'}); return; }
  if (act === 'deduct-timeline-reset') { deduction.timeline = []; deductionError = ''; openModal({kind:'deduction'}); return; }
  if (act === 'deduct-culprit') { deductionError = ''; deduction.culprit = Number(el.dataset.v); openModal({kind:'deduction'}); return; }
  if (act === 'deduct-hint') {
    const c = game.current;
    const info = deductionHintTarget(c);
    const first = info.issue;
    if (!first) return;
    if (info.locked) {
      deduction.hintTarget = first.key;
      deduction.hintLevel = -1;
      openModal({ kind: 'deduction' });
      const lockedCard = document.querySelector<HTMLElement>('.modal-card');
      if (lockedCard) lockedCard.scrollTop = 0;
      return;
    }
    const level = deduction.hintTarget === first.key ? Math.max(0, Math.min(3, deduction.hintLevel ?? 0)) : 0;
    if (level >= 3) return;
    deduction.hintTarget = first.key;
    deduction.hintLevel = level + 1;
    c.hintUses = (c.hintUses ?? 0) + 1;
    openModal({ kind: 'deduction' });
    const card = document.querySelector<HTMLElement>('.modal-card');
    if (card) card.scrollTop = 0;
    return;
  }
  if (act === 'deduct-go') {
    const c = game.current;
    if (c.deductionCommitted) { openModal({ kind: 'verdict' }); return; }
    const incomplete = deductionIncompleteText();
    if (incomplete) {
      deductionError = incomplete;
      openModal({kind:'deduction'});
      return;
    }
    c.deductionCommitted = true;
    const score = deductionScoreFor(c);
    c.deductionRatio = score.ratio;
    c.deductionCorrect = score.correct === score.total;
    deductionError = '';
    verdictDraft = { kind: null, target: null };
    openModal({kind:'verdict'});
    return;
  }
  if (act === 'verdict-kind') { const kind = el.dataset.kind as VerdictKind; verdictDraft = { kind, target: kind === 'accuse' ? (deduction.culprit ?? null) : null }; openModal({kind:'verdict'}); return; }
  if (act === 'verdict-target') { const p = Number(el.dataset.p); if (deduction.culprit !== null && deduction.culprit !== undefined && p !== deduction.culprit) return; verdictDraft.target = p; openModal({kind:'verdict'}); return; }
  if (act === 'verdict-back') { verdictDraft = { kind: null, target: null }; openModal({kind:'verdict'}); return; }
  if (act === 'verdict-confirm') {
    const d = verdictDraft;
    if (!d.kind) return;
    if (d.kind === 'accuse') {
      if (d.target === null) return;
      showArchive({ kind: 'accuse', target: d.target });
    } else {
      showArchive({ kind: d.kind });
    }
    return;
  }
  if (act === 'saves') { openModal({ kind: 'saves' }); return; }
  if (act === 'save-slot') {
    const i = Number(el.dataset.i);
    const current = screen === 'menu' ? record?.run : snapshotRun();
    if (!current) return;
    const sg = (current as { game?: { day?: number; slot?: number; activeId?: number; cases?: { title?: string }[] } }).game;
    const base = record ?? { loop: game.loop, endings: [], achievements: [...game.achievements], lastRun: null };
    const slots = Array.from({ length: 3 }, (_, k) => base.slots?.[k] ?? null);
    slots[i] = {
      at: new Date().toISOString(),
      day: sg?.day ?? 1,
      slot: sg?.slot ?? 0,
      title: sg?.cases?.[sg?.activeId ?? 0]?.title ?? '未命名案件',
      snapshot: current,
    };
    record = { ...base, slots };
    persistRecord();
    openModal({ kind: 'saves' });
    return;
  }
  if (act === 'load-slot') {
    const slot = record?.slots?.[Number(el.dataset.i)];
    if (!slot) return;
    modal = null;
    modalWasOpen = false;
    document.body.classList.remove('modal-open');
    document.documentElement.classList.remove('modal-open');
    restoreRun(slot.snapshot);
    return;
  }
  if (act === 'delete-slot') {
    const i = Number(el.dataset.i);
    const currentRecord = record;
    if (!currentRecord?.slots?.[i]) return;
    const slots = Array.from({ length: 3 }, (_, k) => currentRecord.slots?.[k] ?? null);
    slots[i] = null;
    record = { ...currentRecord, slots };
    persistRecord();
    openModal({ kind: 'saves' });
    return;
  }
  if (act === 'settings') { openModal({ kind: 'settings' }); return; }
  if (act === 'settings-zoom') { settings.zoom = Number(el.dataset.v); saveSettings(); openModal({ kind: 'settings' }); return; }
  if (act === 'settings-volume') { settings.volume = Number(el.dataset.v); saveSettings(); openModal({ kind: 'settings' }); return; }
  if (act === 'archive-index') {
    openModal({ kind: 'archive-index' });
    return;
  }
  if (act === 'reopen-timed') {
    openModal({ kind: 'confirm', action: 'reopen', id: Number(el.dataset.id) });
    return;
  }
  if (act === 'prior') {
    openModal({ kind: 'prior', id: Number(el.dataset.id) });
    return;
  }
  if (act === 'archive-review') {
    reviewMode = false;
    postMode = true;
    drawerOpen = false;
    document.body.classList.remove('drawer-open');
    screen = 'case';
    casePage();
    return;
  }
  if (act === 'archive-return') {
    reviewMode = false;
    postMode = false;
    screen = 'archive';
    renderArchive();
    return;
  }
  if (act === 'archive-post') {
    reviewMode = false;
    postMode = true;
    drawerOpen = true;
    screen = 'case';
    casePage();
    return;
  }
  if (act === 'post-talk') {
    openModal({ kind: 'posttalk', p: Number(el.dataset.p) });
    return;
  }
  if (act === 'post-talk-side') {
    openModal({ kind: 'posttalk', b: el.dataset.b });
    return;
  }
  if (act === 'post-question') {
    const p = el.dataset.p ? Number(el.dataset.p) : undefined;
    const b = el.dataset.b || undefined;
    const kind = el.dataset.kind!;
    const key = p !== undefined ? `p:${p}` : `b:${b}`;
    const askedKey = `${key}:${kind}`;
    if (postAsked.includes(askedKey)) return;
    const prof = p !== undefined ? person(c, p) : (TOWN.find((x) => x.id === b) ?? TOWN[0]!);
    if (kind === 'detail' && p !== undefined && (((c.detailStage[p] ?? 0) > 0) || !prof.detail)) return;
    if (kind === 'detail2' && p !== undefined && (((c.detailStage[p] ?? 0) >= 2) || !prof.detail2)) return;
    if (kind === 'detail3' && p !== undefined && (((c.detailStage[p] ?? 0) >= 3) || !prof.detail3)) return;
    if (kind === 'why' && p !== undefined && (c.whyAsked.includes(p) || !prof.why)) return;
    const introduced = p !== undefined
      ? c.knowledge[p] !== undefined
      : (b ? (c.bystanderDialogue[b]?.length ?? 0) > 0 : false);
    const chainKinds = kind === 'detail' || kind === 'detail2' || kind === 'detail3' || kind === 'why';
    if (chainKinds && !introduced && !postAsked.includes(`${key}:before`)) return;
    if (kind === 'detail2' && !postAsked.includes(`${key}:detail`) && !(p !== undefined && (c.detailStage[p] ?? 0) >= 1)) return;
    if (kind === 'detail3' && !postAsked.includes(`${key}:detail2`) && !(p !== undefined && (c.detailStage[p] ?? 0) >= 2)) return;
    const q = kind === 'after'
      ? '判决之后，你打算怎么办？'
      : kind === 'before'
        ? '案发前，你做了什么？'
        : kind === 'detail'
          ? (prof.detailQuestion ?? '再说细一点。')
          : kind === 'detail2'
            ? (prof.detail2Question ?? '还有哪一处对不上？')
            : kind === 'detail3'
              ? (prof.detail3Question ?? '最后那一页写的是什么？')
              : (prof.whyQuestion ?? '为什么？');
    const answer = kind === 'after'
      ? postVerdictLine(c, prof)
      : kind === 'before'
        ? (prof.tell ?? '')
        : kind === 'detail'
          ? (prof.detail ?? '')
          : kind === 'detail2'
            ? (prof.detail2 ?? '')
            : kind === 'detail3'
              ? (prof.detail3 ?? '')
              : (prof.why ?? '');
    if (!answer) return;
    postAsked.push(askedKey);
    c.postInsight += 1;
    const costKind: 'after' | 'before' | 'detail' | 'why' = kind === 'after' ? 'after' : kind === 'before' ? 'before' : kind === 'why' ? 'why' : 'detail';
    const cost = postCostFor(c, prof, costKind);
    const prevDay = game.day;
    postTurns[key] = [...(postTurns[key] ?? []), { q, a: answer }];
    saveProgress();
    game.spend(cost);
    if (game.over) { renderEnding(); return; }
    // 跨到下一案的时间了，但玩家还在看对方的回答：等关闭当前对话后再跳。
    if (game.day > prevDay) pendingPostAdvance = prevDay;
    saveProgress();
    if (game.pending.length) { openModal({ kind: 'event' }); return; }
    openModal({ kind: 'posttalk', p, b });
    return;
  }
  if (act === 'archive-continue' || act === 'archive-next') {
    if (game.nextCase()) {
      reviewMode = false; postMode = false; postAsked = []; postTurns = {}; deduction = { time: null, scene: null }; deductionError = ''; bystanderWho = ''; advocateTurns = [];
      if (FIELD_UI) { void fieldEnter(game.activeId); } else { screen = 'case'; openIntro(game.activeId); }
    }
    else if (game.over) { renderEnding(); }
    else { openModal({ kind: 'town' }); }
    return;
  }
  if (act === 'archive-resume') {
    const resumed = game.resumePaused();
    if (!resumed) { renderArchive(); return; }
    resetDeduction();
    reviewMode = false;
    postMode = false;
    postAsked = [];
    postTurns = {};
    bystanderWho = '';
    advocateTurns = [];
    drawerOpen = false;
    modal = null;
    document.body.classList.remove('drawer-open');
    if (FIELD_UI) {
      void fieldEnter().then(() => { if (!game.over && game.pending.length) openModal({ kind: 'event' }); });
      return;
    }
    screen = 'case';
    if (game.over) { renderEnding(); return; }
    if (game.pending.length) { openModal({ kind: 'event' }); return; }
    casePage();
    return;
  }
  if (act === 'archive-wait') {
    const prevDay = game.day;
    game.waitDay();
    if (maybeShowNextCase(prevDay)) return;
    if (game.over) { renderEnding(); return; }
    if (game.pending.length) { openModal({ kind: 'event' }); return; }
    renderArchive();
    return;
  }
  if (act === 'archive-town') { openModal({ kind: 'town' }); return; }
  if (act === 'archive-walk') {
    if (game.timeLeft <= 0) { game.finishTime(); renderEnding(); return; }
    game.spend(1);
    if (game.over) { renderEnding(); return; }
    archiveWalkNote = WALK_LINES[Math.floor(Math.random() * WALK_LINES.length)]!;
    renderArchive();
    return;
  }
  if (act === 'archive-submit') { openModal({ kind: 'confirm', action: 'submit' }); return; }
  if (act === 'confirm-yes') {
    const action = el.dataset.action;
    modal = null;
    if (action === 'submit') { game.finishTime(); renderEnding(); return; }
    if (action === 'reopen') {
      const c = game.cases[Number(el.dataset.id)];
      if (!c || game.over) { renderEnding(); return; }
      const res = game.reopenTimedOut(c);
      if (!res.ok) { openModal({ kind: 'confirm', action: 'reopen', id: c.id }); return; }
      resetDeduction();
      reviewMode = false;
      postMode = false;
      postAsked = [];
      postTurns = {};
      bystanderWho = '';
      advocateTurns = [];
      drawerOpen = false;
      document.body.classList.remove('drawer-open');
      screen = 'case';
      if (game.over) { renderEnding(); return; }
      if (game.pending.length) { openModal({ kind: 'event' }); return; }
      casePage();
      return;
    }
    performWait();
    return;
  }
  if (act === 'epilogue-close') { record = game.record() as unknown as typeof record; modal=null; board(); return; }
  if (act === 'event-choice') { const i=Number(el.dataset.i); const lines=game.chooseEvent(i); if (game.over) { renderEnding(); return; } if (game.pending.length) { openModal({kind:'event'}); } else { modal=null; if (screen==='case') casePage(); else if (screen==='archive') renderArchive(); else if (screen==='field') render(); else board(); } return; }
});

function checkDeadline(): boolean {
  const c = game.current;
  if (game.over || !c || c.status !== 'active' || c.reopened || game.day <= c.startDay) return false;
  // 时间刚好跨过下一案/归档线时，先把眼前这段对话或盘查结果留给玩家看完；
  // 关闭弹窗后 render()/casePage() 会再次进入这里完成归档与跳转。
  if (modal) return false;
  pendingPostAdvance = null;
  game.missCase(c);
  postMode = false;
  reviewMode = false;
  drawerOpen = false;
  modal = null;
  postAsked = [];
  postTurns = {};
  deduction = { time: null, scene: null };
  deductionError = '';
  document.body.classList.remove('drawer-open');
  game.pending = [];
  if (game.nextCase()) {
    screen = FIELD_UI ? 'field' : 'case';
    openIntro(game.activeId);
    return true;
  }
  if (game.over) {
    renderEnding();
    return true;
  }
  screen = 'menu';
  menu();
  return true;
}


function maybeShowNextCase(prevDay: number): boolean {
  pendingPostAdvance = null;
  if (game.pausedStack.length) return false;
  if (game.day <= prevDay || game.over) return false;
  if (!game.current || game.current.status !== 'solved') return false;
  const next = game.cases[game.activeId + 1];
  if (!next || game.day < next.startDay) return false;
  if (!game.nextCase()) return false;
  modal = null;
  postMode = false;
  reviewMode = false;
  drawerOpen = false;
  document.body.classList.remove('drawer-open');
  postAsked = [];
  postTurns = {};
  game.pending = [];
  screen = FIELD_UI ? 'field' : 'case';
  openIntro(game.activeId);
  return true;
}

function maybeEvent(): void {
  if (game.pending.length) { openModal({kind:'event'}); }
  else if (game.over) { renderEnding(); }
  else if (screen==='case') casePage();
}

if (window.v2Win) {
  document.body.classList.add('electron');
  document.querySelectorAll<HTMLElement>('[data-win]').forEach((el) => {
    el.addEventListener('click', () => {
      if (el.dataset.win === 'min') window.v2Win?.minimize();
      else if (el.dataset.win === 'max') window.v2Win?.toggleMax();
      else window.v2Win?.close();
    });
  });
}
if (window.v2OnBackground) {
  window.v2OnBackground((hidden) => {
    setAppBackground(hidden);
    if (hidden) forceSaveProgress();
    else if (musicOn && !music) musicTrack(screen === 'menu' ? 'menu' : game.day >= 4 ? 'night' : 'case');
  });
}
if (testMode) {
  window.__v2test = {
    audioState() {
      return { has: Boolean(music), paused: music ? music.paused : null, background: appInBackground, musicOn };
    },
    placements() {
      const c = game.current;
      if (!c) return null;
      ensureEvidencePlace(c);
      return { ...(c.evidencePlace ?? {}) };
    },
    allPlacements() {
      return game.cases.map((c) => {
        ensureEvidencePlace(c);
        return { id: c.id, title: c.title, place: { ...(c.evidencePlace ?? {}) } };
      });
    },
    caseInfo() {
      const c = game.current;
      if (!c) return null;
      return {
        id: c.id,
        title: c.title,
        cast: c.cast.map((_, p) => personName(c, p)),
        convicted: game.convicted.map((i) => TOWN[i]?.name ?? ''),
        missing: game.missing?.name ?? null,
        evidence: [...c.evidence],
        clock: game.timeLabel(),
        day: game.day,
        slot: game.slot,
      };
    },
    achievementState() {
      const ids = achievementIds();
      return {
        game: [...game.achievements],
        record: [...(record?.achievements ?? [])],
        got: visibleAch().filter((a) => ids.has(a.id)).map((a) => a.id),
        total: visibleAch().length,
        endings: [...(record?.endings ?? [])],
      };
    },
    answers() {
      const c = game.current;
      if (!c) return null;
      ensureEvidencePlace(c);
      return {
        id: c.id,
        arch: c.picked.c.arch,
        correctVerdict: c.picked.c.arch === 'B' ? 'suspend' : 'accuse',
        time: c.picked.c.t,
        scene: c.picked.c.scene,
        special: specialFor(c)?.answer ?? null,
        method: methodQuiz(c)?.answer ?? null,
        culprit: c.picked.c.culprit,
        timeline: timelineFor(c).map((_, i) => i),
        evidence: evidenceDefs(c).find((d) => d.key)?.id ?? null,
        specialReady: specialReady(c),
        asked: askedCount(c),
        evidenceCount: c.evidence.length,
        reopened: c.reopened === true,
        hintUses: c.hintUses ?? 0,
        placements: { ...(c.evidencePlace ?? {}) },
      };
    },
  };
}

initGlossaryTip();
boot().then(() => { window.__v2Booted = true; }).catch((err) => {
  const message = String(err && (err as Error).stack || err);
  window.__v2LastError = message;
  if (window.__v2ShowBootError) window.__v2ShowBootError(message);
});
