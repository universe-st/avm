/** 第一章第五节 · 养心殿 1-A 至 5-B。演出与交互节点在地图包，台词只在这里。 */
import type { DialogueLine } from './dialogue';

export const YANGXIN_GREETINGS = {
  guard: ['参见蒋妃娘娘！', '娘娘金安，快让道！'],
  eunuch: ['哎哟，蒋妃娘娘移驾啦！', '奴才给娘娘请安！'],
} as const;

export const YANGXIN_LINES = {
  opening: [
    { speaker: '周全（蒋妃形态）', text: '（呼……真混进养心殿了。裙摆别踩着，肩膀收着点，眼神放温柔——）' },
    { speaker: '周全（蒋妃形态）', text: '（总算摸到老郑的地盘了。御膳房那俩厨子早被我截了胡，他这会儿多半正饿着肚子干等呢。）' },
    { speaker: '小白', portraitEmotion: 'thinking', text: '提醒：当前已进入梦域核心区域。此地普通卫兵仍受梦主礼制约束，会对「蒋妃」形态主动让路。' },
    { speaker: '小白', portraitEmotion: 'thinking', text: '但检测到院内混杂数名直属内廷管事的执事巡查，其观察阈值极高。切勿在他们正面近距停留，以免行止破绽暴露身份。' },
    { speaker: '周全（蒋妃形态）', text: '（明白——普通兵不用理，见着带查验眼神的眼线绕着走。赶紧去正院找老郑！）' },
    { systemNote: true, text: '以蒋妃形态穿过前院，前往养心殿中庭寻找郑卿。注意避开带查验标记的内廷眼线正面视线。' },
  ],
  scrutiny: [
    { speaker: '内廷眼线', text: '且慢——娘娘今日这步幅，怎的迈得比禁军校尉还大？还有方才这袖子甩的……' },
    { speaker: '周全（蒋妃形态）', text: '咳、咳！本宫今日鞋跟硌脚，先回偏门换双绣鞋，不必多礼！' },
  ],
  escaped: [
    { speaker: '周全（蒋妃形态）', text: '（好险，差点被盯穿！这帮眼线眼睛毒得很，还是从东西边廊绕过去稳妥。）' },
  ],
  eavesdrop: [
    { speaker: '太监甲', text: '我的老祖宗哎，肯、麦二位御厨这趟怎么还没影儿？日头都偏西了！' },
    { speaker: '太监乙', text: '嘘，小点声！皇上刚在殿里拍了三回桌子，念叨着「秘制脆皮鸡」再不送来就要治御膳房的罪——这会儿等急了，干脆负手走到中庭院子里透风去了！' },
    { speaker: '太监甲', text: '那楚公公呢？今儿怎的不在殿前劝着点？' },
    { speaker: '太监乙', text: '楚公公方才脸色阴得吓人，带了一队人去前头查巡去了，说是怕有人混进宫里坏了规矩。咱俩赶紧候着，千万别撞他枪口上！' },
    { speaker: '周全（蒋妃形态）', text: '（……老麦老肯早被我顺手收拾了，他俩上哪儿送鸡去？怪不得老郑等急了跑到院子里头来了——趁楚公公不在，正好去会会他！）' },
  ],
  menu: [
    { text: '木牌上歪歪扭扭刻着一行朱砂大字：「传旨御膳房：疯狂星期四特供脆皮鸡双份、多放孜然、配冰镇甜水，十息之内送至养心殿！」' },
    { speaker: '周全（蒋妃形态）', text: '（……「十息之内」，老郑你当御膳房是无人机闪送啊？不过你这狗爬体，都当皇帝了，也不能找个代笔的？）' },
  ],
  peek: [
    { speaker: '周全（蒋妃形态）', text: '（嘿，果然在院子里！走得跟个陀螺似的，怕是等的急了吧？）' },
    { speaker: '周全（蒋妃形态）', text: '（周围也没见着太多闲杂人等……走，绕过垂花门，正经去「拜见陛下」！）' },
  ],
  box: [
    { text: '纸笺上歪歪斜斜写着三行朱批：「一、莫结巴；二、莫低头看鞋尖；三、若她笑，朕便从容颔首，切忌手足无措。」末尾被人用墨笔狠狠涂了个叉，旁注两个字：「办不到」。' },
    { speaker: '周全（蒋妃形态）', text: '（哈哈哈，连自己都批了个「办不到」……老郑，兄弟今天非得帮你现场演练一下不可！）' },
  ],
  meet: [
    { speaker: '郑卿', portraitEmotion: 'frown', text: '老麦老肯这两个家伙，平时端个盘子跑得比谁都快，今儿怎么磨磨蹭蹭的！' },
    { speaker: '郑卿', portraitEmotion: 'frown', text: '朕的秘制脆皮鸡要是凉了，看朕不罚他们抄一百遍……嗯？脚步声？可算来了！' },
    { speaker: '郑卿', portraitEmotion: 'shocked', text: '……蒋、蒋爱妃？！' },
    { speaker: '郑卿', portraitEmotion: 'happy', text: '你、你怎么……亲自到养心殿来了？！' },
    { speaker: '郑卿', portraitEmotion: 'awkward', text: '那、那个……你……你好……不对，咳！爱妃平身！不对，你也没跪……' },
    { speaker: '郑卿', portraitEmotion: 'awkward', text: '朕是说……今日风、风挺大……不是，海棠开得……挺圆……你吃饭了吗？不对，朕还没吃呢……' },
    { speaker: '周全（蒋妃形态）', text: '（不是吧，在自己梦里当皇帝都能怂成这样？）' },
    { speaker: '小白', portraitEmotion: 'thinking', text: '目标确认：梦主「郑卿」。当前无护卫随行，警戒值为零。请尽快接近并唤出「解」，执行解离操作。' },
    { speaker: '周全（蒋妃形态）', text: '（……算了，机会难得，先逗他两句再动手。）' },
  ],
  grievance: [
    { speaker: '周全（蒋妃形态）', text: '陛下……您有多久没来看臣妾了？莫不是国事繁忙，心里早就……不喜欢臣妾了？' },
    { speaker: '郑卿', portraitEmotion: 'shocked', text: '不、不不不不不！蒋爱妃，朕怎么会……怎么会不喜欢你！' },
    { speaker: '郑卿', portraitEmotion: 'awkward', text: '朕只是……批奏折……操劳国事……还、还怕去得太勤，惊扰了爱妃清静！' },
    { speaker: '周全（蒋妃形态）', text: '（舌头都打结了……再加把火。）' },
  ],
  letter: [
    { speaker: '周全（蒋妃形态）', text: '陛下，臣妾方才在坤宁宫东墙外散步，拾到好大一摞写废的手谕……上头还画着海棠与水池呢。陛下怎么写了那么多，一封也不肯递进门呀？' },
    { speaker: '郑卿', portraitEmotion: 'shocked', text: '什、什么废谕？！东墙外怎么会……不是，那不是朕写的！不对，是朕写的——可那是练字！纯属练字！' },
    { speaker: '郑卿', portraitEmotion: 'awkward', text: '爱妃你别笑话朕了……朕只是……字太丑，怕递过去叫你看轻了……' },
    { speaker: '周全（蒋妃形态）', text: '（当场社死。再加把火。）' },
  ],
  promise: [
    { speaker: '周全（蒋妃形态）', text: '罢了，臣妾本就配不上陛下这样的英雄豪杰。还是江山社稷要紧，陛下往后……不必再来看臣妾了。' },
    { speaker: '小白', portraitEmotion: 'thinking', text: '……检测到执行单元正在进行大量与任务无关的戏剧化冗余交互。' },
    { speaker: '周全（蒋妃形态）', text: '（别吵，我这叫麻痹目标。）' },
    { speaker: '郑卿', portraitEmotion: 'shocked', text: '蒋爱妃！你别走！朕……朕是真的欢喜你！' },
    { speaker: '郑卿', portraitEmotion: 'awkward', text: '什么江山社稷，哪、哪有你重要啊！只要你不生气，朕什么都答应你！' },
    { speaker: '周全（蒋妃形态）', text: '（噫，手劲还挺大。最后逗两句就动手。）' },
    { speaker: '周全（蒋妃形态）', text: '真、真的什么都答应臣妾？那陛下发誓，以后不许再见别的女人。' },
    { speaker: '郑卿', portraitEmotion: 'happy', text: '当然！这诺大的后宫里，从头到尾就只有你一个女人！' },
    { speaker: '周全（蒋妃形态）', text: '（得了，合着还是个纯爱战神。）' },
    { speaker: '周全（蒋妃形态）', text: '那陛下还得答应臣妾，以后什么都听臣妾的！' },
    { speaker: '郑卿', portraitEmotion: 'happy', text: '当然！爱妃说什么，朕都听！' },
  ],
  chicken: [
    { speaker: '周全（蒋妃形态）', text: '那陛下也得答应臣妾——从今往后，再也不许吃炸鸡、汉堡和脆皮鸡了！' },
    { speaker: '郑卿', portraitEmotion: 'shocked', text: '不！' },
    { speaker: '周全（蒋妃形态）', text: '……嗯？' },
    { speaker: '郑卿', portraitEmotion: 'awkward', text: '不……不用说！戒！朕连夜把御膳房改成素斋馆都行！' },
    { speaker: '周全（蒋妃形态）', text: '（连这都能放弃……兄弟，以后怕是要吃大亏啊。）' },
  ],
  blade: [
    { speaker: '小白', text: '距离 0.9 米，目标防御完全解除。立即执行解离。' },
    { speaker: '周全（蒋妃形态）', text: '（……只要这一刀下去，就能把老郑从这个假皇宫里拽醒了吧。）' },
  ],
  interruption: [
    { speaker: '楚公公', text: '陛下！陛下！！' },
    { speaker: '楚公公', text: '你这不知廉耻的东西！陛下国事繁忙，岂容你在此妖言惑众、乱他勤政爱民之心？！还不快滚回坤宁宫去！' },
    { speaker: '郑卿', portraitEmotion: 'frown', text: '楚公公！这是朕的爱妃！什么时候轮到你在朕面前动手动脚、如此放肆？！' },
    { speaker: '楚公公', text: '呵……陛下。' },
    { speaker: '楚公公', text: '太上皇创业未半而中道摆烂，今天下大乱，此诚危急存亡之秋也！太上皇不以臣卑鄙，将陛下托付于臣，臣岂敢不报太上皇之天恩？' },
    { speaker: '楚公公', text: '如今陛下竟沉迷美色、荒废正业，如何对得起太上皇的栽培？如何才能成为圣贤之君？！' },
    { speaker: '周全（蒋妃形态）', text: '（这都什么跟什么？九五之尊连谈个恋爱都不行？）' },
    { speaker: '周全（蒋妃形态）', text: '（……他到底是有多怕他爸啊！）' },
  ],
  warning: [
    { speaker: '小白', text: '警告！高危信号确认：对象「楚公公」系精英级矿工伪装！' },
    { speaker: '小白', text: '重复——「楚公公」是精英级矿工伪装！立即放弃纠缠，优先对梦主执行解离！' },
    { speaker: '周全（蒋妃形态）', text: '什么？！楚老师——不对，楚公公是精英矿工？！' },
    { speaker: '楚公公', text: '呵！' },
    { speaker: '郑卿', portraitEmotion: 'frown', text: '……是你？！之前突然闯入宫殿的那个刺客！竟然变成爱妃的模样戏弄于朕！！' },
    { speaker: '周全', portraitEmotion: 'shocked', text: '（完了，被认出来了！）' },
  ],
  fight: [
    { speaker: '郑卿', portraitEmotion: 'frown', text: '楚公公！给朕杀了这妖人！！' },
    { speaker: '周全', portraitEmotion: 'shocked', text: '老郑你睁大眼睛看看啊，他都长电锯了！！——靠，只能先硬着头皮迎战了！' },
  ],
  peekAgain: [{ speaker: '周全（蒋妃形态）', text: '（嘿，果然在院子里！）' }],
} as const satisfies Record<string, readonly DialogueLine[]>;

export const YANGXIN_CHOICES = {
  tease: { title: '逗逗陛下', items: [
    { id: 'grievance', label: '陛下有多久没去坤宁宫看臣妾了？\n莫不是……厌了臣妾？' },
    { id: 'letter', label: '臣妾在坤宁宫东墙外，\n拾着好些没署名的手谕呢……\n陛下不解释解释？' },
  ] },
  oath: { title: '再加一条', items: [
    { id: 'burger', label: '那从今往后，不许再吃炸鸡汉堡了！' },
    { id: 'crispy', label: '连御膳房的秘制脆皮鸡，也一并戒了！' },
  ] },
  blade: { title: '目标防御已解除', items: [{ id: 'draw', label: '唤出「解」' }], timeoutMs: 4800 },
} as const;
