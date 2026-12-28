/**
 * V22 学習モードの授業（裏方の設備）：モーター側・地下（油圧や水）・電気室・運転室
 * 工程の授業（lessonData.js）の後ろへつなぐ。電気室はどのラインも同じ作りなので、共通の文章にラインごとの一言を足す
 * view は視点キー、または { pos, target, xray?, floor?, elec? }（視点のボタンが無い場所）
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const freeze = Object.freeze;
    const spot = function (pos, target, see) { return freeze(Object.assign({ pos: freeze(pos), target: freeze(target) }, see || {})); };
    /** o: { fx, theory, control } */
    const U = function (view, step, title, text, eq, care, o) {
        const m = o || {};
        return freeze({ view: view, step: step, title: title, text: text, eq: freeze(eq), care: freeze(care), fx: freeze(m.fx || []), theory: m.theory || null, control: freeze(m.control || []), follow: 'eq' });
    };
    const POWER = ['P = \\frac{2π·n·G}{60}', 'トルク G（N·m）と回転数 n（回/分）を掛けると、モーターの動力 P（W）になります。'];
    const PUMP = ['P = p·Q', '圧力 p と流量 Q を掛けると、ポンプが液へ渡す動力になります。'];
    const PUSH = ['F = p·A', '圧力 p に、シリンダーの面積 A を掛けると、押す力になります。圧力を上げれば、小さなシリンダーで大きな力が出ます。'];

    /** 電気室1階：電力の通り道 */
    const power = function (key, step, what) {
        const e = function (k) { return key + '_' + k; };
        return U('electrical', step, '電気室（1階）：電力の通り道',
            '工場へ届いた22 kVの電気を、3.3 kVや400 Vへ下げて配ります。速さを変えるモーターへは、いったん直流に直し、好きな周波数の交流に作り直して送ります。' + what,
            [e('hhv_in1'), e('tr1'), e('hv_st1'), e('drv_conv1'), e('drv_cap1'), e('drv_inv1'), e('mcc1')],
            ['電源を切っても、直流平滑のコンデンサには電気が残ります。放電を待ち、検電してから触れます。',
                '高圧の充電部は、触れなくても、近づくだけで感電します。決めた距離より内側へ入ってはいけません。',
                '点検の前に、遮断器を切って引き出し、鍵と札を掛けます。ほかの人が誤って電源を入れるのを防ぎます。'],
            { fx: [['I = \\frac{P}{\\sqrt{3}·V·cosφ}', '同じ電力なら、電圧 V が高いほど電流 I が小さくなり、電線の損失が減ります。大きな電力を高い電圧で受ける理由です。'],
                ['n ≈ \\frac{120·f}{p}', 'モーターの回転数 n は、周波数 f で決まります（p は極の数）。インバータは、周波数と電圧を変えて速さを変えます。']], theory: 'motor' });
    };
    /** 電気室2階：制御の頭脳 */
    const brain = function (key, step, what, control) {
        const e = function (k) { return key + '_' + k; };
        return U('electrical', step, '電気室（2階）：制御の頭脳',
            'センサーの信号を入出力盤で受け、PLC（機械を動かすコンピューター）が計算して、弁やモーターへ指令を返します。' + what,
            [e('plc_io1'), e('plc_cpu1'), e('plc_hs1'), e('safety1'), e('net1'), e('srv1'), e('ups1')],
            ['運転中にプログラムを書き換えたり、信号を強制的に入れたりすると、機械が思わぬ動きをします。手順と許可が必要です。',
                '安全の信号は、ふつうの制御とは別の盤で受けます。インターロックを外して運転してはいけません。',
                '停電しても、無停電電源が制御を短い間だけ保ちます。その間に、安全に止めます。'],
            { control: control });
    };

    const UTILITY_LESSONS = freeze({
        zrm: freeze([
            U(spot([7.6, 5.2, -13.0], [0.4, 1.5, -5.6]), 'rolling', 'モーター側：回す力の通り道',
                '運転する側の反対側を、モーター側（駆動側）と呼びます。主電動機の回転を、減速機とピニオンスタンドで4本に分け、スピンドルで中間ロールへ伝えます。板に触れるワークロールは、中間ロールとの摩擦で回ります。',
                ['main_motor', 'pinion_stand', 'spindles', 'ltr_drive', 'rtr_drive', 'gear_lube_unit'],
                ['回っている軸に、服や手袋が巻き込まれます。運転中は柵の中へ入りません。', '潤滑油が止まると、歯車と軸受が短い時間で焼き付きます。油の圧力が下がれば、自動で止まります。'],
                { fx: [POWER], theory: 'motor', control: ['c_tension'] }),
            U('basement', 'rolling', '地下（セラー）：油圧とクーラント',
                '1階の機械を動かす油と、ロールを冷やす圧延油は、床の下の地下室から送ります。使った圧延油は戻ってきたものをろ過し、冷やしてから、もう一度使います。',
                ['hpu_unit', 'servo_valve_stand', 'coolant_tank', 'coolant_filter', 'coolant_cooler', 'coolant_pump'],
                ['高圧の油が細く噴き出すと、皮膚を突き破ります。漏れている所を、手で探してはいけません。', '圧延油は燃えます。漏れをためず、火気を持ち込みません。', '炭酸ガスの消火設備がある場所では、警報が鳴ったらすぐに外へ出ます。ガスで息ができなくなります。'],
                { fx: [PUSH, PUMP], control: ['c_flow'] }),
            power('zrm_er', 'rolling', 'このラインでは、圧延機とリールの大きなモーターが主な行き先です。'),
            brain('zrm_er', 'rolling', '板厚・張力・形状の制御は、とくに速い計算が要るので、専用の高速制御PLCが受け持ちます。', ['c_gauge', 'c_shape']),
            U('pulpit_monitor', 'rolling', '運転室：見て、判断する',
                '2階の運転室から、圧延機と左右のリールを見渡します。画面で荷重・張力・板厚・形状を見て、自動制御に任せながら、外れた時に手で直します。',
                ['operator_pulpit', 'mill_operator_desk', 'line_sensors'],
                ['画面の数字だけでなく、音・振動・板の見た目も確かめます。センサーが壊れていることもあります。', '起動の前に、ラインに人がいないことを確かめ、警報を鳴らしてから動かします。'],
                { control: ['c_gauge', 'c_tension'] })
        ]),
        pltcm: freeze([
            U(spot([76.5, 7.6, -13.5], [61.5, 1.6, -6.2]), 'steady_and_prep2', 'モーター側：5台の主機',
                '圧延機の裏側に、1スタンドごとにモーター・減速機・スピンドルが並びます。後ろのスタンドほど板が速いため、減速の割合を変えて速く回します。',
                ['pltcm_tcm_drives', 'pltcm_tcm_gearbox', 'pltcm_tcm_motor_cooling', 'pltcm_tcm_drive_platform'],
                ['1台だけ急に止めると、板が張って切れるか、たるんで折り重なります。5台をそろえて減速します。', 'モーターは熱を持ちます。冷却の風が止まると、絶縁が傷みます。'],
                { fx: [POWER, ['h_{1}·v_{1} = h_{2}·v_{2}', '板が薄くなるほど速く流れるので、後ろのモーターほど速く回します。']], theory: 'motor', control: ['c_tension'] }),
            U('basement_coolant', 'steady_and_prep2', '地下（セラー）：油圧とクーラント',
                '地下には、板をためるルーパーのほかに、圧下を動かす高圧の油と、ロールを冷やすクーラントの設備があります。クーラントは板と一緒に流れ落ち、地下で受け、ろ過して戻します。',
                ['pltcm_tcm_coolant_sys', 'pltcm_tcm_filter', 'pltcm_hpu_high', 'pltcm_hpu_low', 'pltcm_looper_pre_tcm', 'pltcm_looper_winch'],
                ['ルーパーの台車は、板をためる時も出す時も、音を立てずに長い距離を動きます。止めて鍵を掛けるまで、通路へ入りません。', '高圧の油が細く噴き出すと、皮膚を突き破ります。漏れている所を、手で探してはいけません。', '床は油でぬれています。滑りにくい靴を履き、走りません。'],
                { fx: [PUSH, PUMP], control: ['c_flow'] }),
            power('pltcm_er1', 'steady_and_prep2', 'このラインでは、圧延機の5台の主機が、もっとも多くの電力を使います。'),
            brain('pltcm_er1', 'steady_and_prep2', '溶接点が今どこにあるかを追いかけ、近づいた機械へ、減速や設定替えの時刻を知らせるのも、ここの仕事です。', ['c_gauge', 'c_tension']),
            U('tcm_monitor', 'steady_and_prep2', '運転室：入側・トリマー・圧延機',
                '長いラインを3つの運転室で分担します。入側は溶接、中央はトリマー、出側は圧延と巻取りを受け持ちます。画面には、荷重・張力・板厚と、溶接点の位置が出ます。',
                ['pltcm_pulpit', 'pltcm_pulpit_entry', 'pltcm_pulpit_trim', 'pltcm_wpd'],
                ['入側が止まっていられる時間は、ルーパーに残った板の長さで決まります。遅れそうなら、早めに声を掛けて全体を減速します。', 'ロール組替や点検の間は、操作禁止の札を掛けます。札を掛けた本人だけが外します。'],
                { fx: [['t = \\frac{L}{v}', 'ルーパーに残った長さ L を、先の工程の速さ v で割ると、入側に残された時間です。']], control: ['c_tension', 'c_gauge'] })
        ]),
        cgl: freeze([
            U(spot([58.6, 5.0, -11.5], [50.4, 1.4, -4.4]), 'steady', 'モーター側：板を送るモーター',
                '板は、ブライドル・ルーパー・調質圧延機などの、たくさんのモーターで送ります。1台が引き過ぎると炉の中の板が切れるため、張力を分け合うように、速さとトルクをそろえます。',
                ['cgl_spm_drive', 'cgl_bridle4', 'cgl_bridle5', 'cgl_entry_looper'],
                ['炉の中の板は、熱くて軟らかくなっています。張力が高すぎると幅が縮み、低すぎると蛇行します。', 'モーター側は通路が狭く、回る軸がむき出しの所もあります。運転中は柵の中へ入りません。'],
                { fx: [POWER, ['\\frac{T_{1}}{T_{2}} ≤ e^{μ·n·θ}', 'ブライドルロールが、前後で付けられる張力の差の限りです。']], theory: 'motor', control: ['c_tension'] }),
            U('basement', 'steady', '地下（セラー）：油圧と循環装置',
                '洗浄の液、機械を冷やす水、シリンダーを動かす油を、地下から送ります。洗浄の液は、汚れを取り除き、温め直してから、くり返し使います。',
                ['cgl_alkali_circulation', 'cgl_hydraulic_unit', 'cgl_cooling_water', 'cgl_hpu_high'],
                ['アルカリの液は、目に入ると失明のおそれがあります。保護めがねを掛け、洗眼器の場所を先に確かめます。', '炉のガスには水素と窒素が入っています。地下などのくぼんだ場所では、入る前に酸素の濃度を測ります。'],
                { fx: [PUSH, PUMP], control: ['c_flow'] }),
            power('cgl_er1', 'steady', 'このラインでは、板を送るモーターのほかに、亜鉛を温める誘導加熱の電源もあります。'),
            brain('cgl_er1', 'steady', '付着量や炉の温度は、板の速さが変わると一緒に変えます。溶接点が近づくと、次の板の条件へ順に切り替えます。', ['c_coating', 'c_heat']),
            U('monitor', 'steady', '運転室：入側・中央・出側',
                '入側・中央・出側の3つの運転室で分担します。中央では、炉の温度・亜鉛の温度・付着量を見張ります。炉とめっきは止められないので、入側と出側はルーパーの残りを見ながら作業します。',
                ['cgl_pulpit_process', 'cgl_pulpit_entry', 'cgl_pulpit_exit', 'cgl_coating_gauge', 'cgl_wpd'],
                ['炉を急に止めると、中の板が焼けて切れます。止める時は、決めた順番で温度と速さを下げます。', '付着量計は、ナイフからかなり離れた所で測ります。直した結果が画面に出るまで、待つ時間があります。'],
                { control: ['c_coating', 'c_heat'] })
        ]),
        steel: freeze([
            U(spot([11.0, 9.6, -9.6], [1.4, 5.8, -2.6]), 'bof_tap', 'モーター側：重い物を動かす力',
                '転炉を傾ける装置、高炉へ風を送る送風機、鋳型を細かく揺らす装置などです。溶けた鋼を扱うので、1台が止まっても安全な側へ動くように、予備を持たせます。',
                ['steel_bof_tilt', 'steel_blower', 'steel_oscillator', 'steel_charging_crane'],
                ['溶けた鋼の入った鍋の下と、その通り道には、決して入りません。', '停電した時も、転炉が勝手に傾かないように、ブレーキが掛かります。ブレーキの点検を欠かしません。'],
                { fx: [POWER], theory: 'motor' }),
            U(spot([54.5, 5.6, -5.0], [45.4, 1.2, -12.4]), 'cast', '油圧と冷却水：熱い設備を守る',
                '熱の近くで動く機械を、油圧で動かし、水で冷やします。連続鋳造では、鋳型とロールの間から大量の水を当てて、鋼を外側から固めます。水が止まると、機械も鋼も持ちません。',
                ['steel_hydraulic_unit', 'steel_cooling_tower', 'steel_secondary_cooling', 'steel_gas_tank'],
                ['溶けた鋼や溶銑が水に触れると、水蒸気爆発が起きます。床のぬれや、水の漏れを見逃しません。', '酸素の配管には、油を付けてはいけません。油が激しく燃えます。', 'アルゴンや窒素がたまる場所では、息ができなくなります。入る前に酸素の濃度を測ります。'],
                { fx: [PUMP, PUSH], control: ['c_flow', 'c_heat'] }),
            power('steel_er1', 'cast', 'この工場では、送風機・クレーン・鋳造機が主な行き先です。'),
            brain('steel_er1', 'cast', '鋳造では、鋳型の中の湯面の高さを測り、流し込む量と引き抜く速さを、休まず直し続けます。', ['c_flow', 'c_heat']),
            U(spot([19.0, 8.0, -3.4], [12.5, 5.4, -11.2]), 'blow', '運転室：転炉と連続鋳造',
                '転炉の運転室では、吹き込む酸素の量と、鋼の温度・炭素の量を見張ります。鋳造の運転室では、湯面の高さと引き抜く速さを見張ります。どちらも、熱と飛び散りから離れて操作します。',
                ['steel_pulpit_bof', 'steel_pulpit_cc', 'steel_lance', 'steel_mold'],
                ['吹錬中は、溶けた鋼が飛び出すことがあります。炉の前へ人を入れません。', '湯面が急に下がった時は、固まった殻が破れたおそれがあります。すぐに引き抜きを止めます。'],
                { control: ['c_flow', 'c_heat'] })
        ]),
        hsm: freeze([
            U(spot([37.5, 7.4, -15.0], [27.0, 1.6, -7.4]), 'coil', 'モーター側：熱い板を延ばす主機',
                '粗圧延機と仕上圧延機の裏側に、大きなモーターが並びます。粗圧延では、板を往復させるために、回る向きを何度も変えます。仕上では、7台の速さをそろえて回します。',
                ['hsm_r1_drive', 'hsm_r2_drive', 'hsm_finish_drive', 'hsm_lube_unit', 'hsm_dc_drive'],
                ['板をかみ込む瞬間に、大きな力が急に掛かります。スピンドルの継手の傷みを、定期的に調べます。', '潤滑油が止まると、減速機が短い時間で焼き付きます。'],
                { fx: [POWER, ['h_{1}·v_{1} = h_{2}·v_{2}', '仕上圧延では、後ろのスタンドほど速く回します。']], theory: 'motor', control: ['c_tension'] }),
            U(spot([33.6, 6.0, -9.6], [27.0, 1.0, -15.4]), 'coil', '油圧・水・スケールの処理',
                'デスケーリングの高圧水、ロールの冷却水、圧下を動かす油を送る設備です。水で落としたスケール（酸化物の粉）は、水と一緒に流し、沈殿槽で沈めて取り除きます。',
                ['hsm_hydraulic_unit', 'hsm_hpu_low', 'hsm_descale_pump', 'hsm_scale_pit', 'hsm_head_tank'],
                ['デスケーリングの水は、約15〜20 MPaの高い圧力です。人に当たると、大けがをします。', '沈殿槽は深く、水が濁って底が見えません。ふたと柵を外したままにしません。'],
                { fx: [PUMP, PUSH], control: ['c_flow'] }),
            power('hsm_er1', 'coil', 'このラインでは、粗と仕上の圧延機、高圧水のポンプが、多くの電力を使います。'),
            brain('hsm_er1', 'coil', '板が来る前に、温度と厚さから、すき間・速さ・水の量を計算して、各機械へ知らせます。', ['c_gauge', 'c_heat']),
            U('monitor', 'coil', '運転室：粗と仕上',
                '粗の運転室は、板の往復と温度を見ます。仕上の運転室は、7台の圧延機とルーパー、巻取機を見ます。板は1本を2分ほどで通り過ぎるため、設定は計算機が出し、人は外れを見張ります。',
                ['hsm_pulpit_finish', 'hsm_pulpit_rough', 'hsm_gauge', 'hsm_mill_sensors'],
                ['先端がどこかで引っ掛かると、後ろから来る板が折り重なります（コブル）。すぐに非常停止し、板が冷えるまで近づきません。', '画面の温度は、水蒸気やスケールで低く出ることがあります。前後の値と比べて判断します。'],
                { control: ['c_gauge', 'c_heat'] })
        ])
    });

    /** 工程の授業の後ろへ、通し番号を付けてつなぐ */
    const all = {};
    Object.keys(global.ZRM.LESSONS).forEach(function (line) {
        const base = global.ZRM.LESSONS[line];
        all[line] = freeze(base.concat(UTILITY_LESSONS[line].map(function (s, i) { return freeze(Object.assign({}, s, { title: (base.length + i + 1) + '. ' + s.title })); })));
    });
    global.ZRM.LESSONS = freeze(all);
})(window);
