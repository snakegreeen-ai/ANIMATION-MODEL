# 鉄鋼ライン 3Dシミュレーター ソースコード・ファイル構成インデックス (`MD/index.md`)

本ドキュメントは、ZRM・PLTCM・CGL・製銑・製鋼・熱延の5ラインを収めた3Dシミュレーターの全ソース・テスト・配布ファイルの機能を要約します（全ファイル3,000行以内）。`src/` と `public/` はどちらも V23 です。

---

## 1. プロジェクトフォルダー構成

| フォルダー | 役割 |
| :--- | :--- |
| `doc/` | 20段リバースミル設備仕様・座標系基準資料 (`zrm_specification.md`)・配置と造形の根拠資料 (`layout_basis.md`)・操作マニュアル (`user_manual.md`) |
| `rule/` | 本プロジェクト独自の開発・3D座標・ID規約 (`project_rules.md`) |
| `src/` | V2 開発用ソースコード一式（ビルド不要・オフライン完結） |
| `public/` | 実アプリ配布用フォルダー（V24 を反映済み。前提ソフト不要） |
| `test/` | 想定テスト・想定外テストプログラムおよび結果レポート |
| `MD/` | 本ファイル (`index.md`) 等の開発管理用ドキュメント |

---

## 2. ソースファイル一覧と機能要約 (`src/`)

| ファイルパス | 行数目安 | 機能要約 |
| :--- | :---: | :--- |
| `src/index.html` | 約503行 | 画面の部品（ライン切替、視点、表示設定、機器一覧、運転モニタ、工程、操作方法）とスクリプトの読込順。 |
| `src/css/learn.css` | 約184行 | V20 「学ぶ」の画面の見た目（地図・見学と学習の札・用語集・安全・理論式・制御・単位）。色は style.css の変数を使う。 |
| `src/css/style.css` | 約625行 | V7 画面の見た目。黒基調・白基調の配色を変数で定義し、文字色は背景に合わせて切り替わる。画面幅への対応。案内の札（`.stage-card`、V26）。 |
| `src/lib/three.min.js` | 同梱OSS | Three.js r147 非モジュール本体（MITライセンス・ローカル同梱）。 |
| `src/data/equipmentData.js` | 約1226行 | ZRM の機器マスターデータ（電気室の盤は `electricalData.js`）（配置階層・単独動作 `actions`・諸元・視点）。V6でPOR周辺の視点を新配置へ更新。 |
| `src/data/processData.js` | 約221行 | ZRM 実寸準拠コイル諸元（φ508〜1,760mm）、拡張自動フロー、カメラプリセット定義。 |
| `src/data/pltcmEquipmentData.js` | 約847行 | PLTCM 全5エリアの機器マスターデータ。V6で全機器の視点・諸元を新配置へ更新。 |
| `src/data/pltcmProcessData.js` | 約192行 | PLTCM 10工程の連続通板＆リピート循環フロー・3段階ロール組替シーケンス(`RC1`〜`RC3`)・9視点プリセット定義。 |
| `src/data/detailEquipmentData.js` | 約267行 | V5 追加詳細設備マスターデータ（ZRM +19＝V8で ZRM 計91機器／PLTCM +28＝V8で計74機器）と新エリア「建屋・共通設備」。既存リストへ重複を防いで追記する。 |
| `src/js/materials.js` | 約1013行 | PBR質感、CAD機械要素の部品、銘板・計量表示器・運転監視画面のテクスチャ。 |
| `src/js/geometryKit.js` | 約484行 | V5 面取り箱/円柱、静止部品の結合（`compactGroup`/`mergeDirect`）、小物の影の除外、ホース・はしご・グレーチング・ポンプ・タンク等の共通部品。 |
| `src/js/materialRealism.js` | 約567行 | V5 質感調整。汚れ・塗装剥がれシェーダー、昼間工場の環境反射、標識・コンクリート・折板壁などの生成テクスチャ。 |
| `src/js/lineLayout.js` | 約523行 | 5ラインの配置座標の唯一の定義元（`ZRM_LAYOUT`/`PLTCM_LAYOUT`/`CGL_LAYOUT`/`STEEL_LAYOUT`/`HSM_LAYOUT`、実行中は変更不可）。床の穴分割 `tileFloor`、接線計算。 |
| `src/js/detailCulling.js` | 約110行 | V6 見えない部品の描画省略（遠方の小部品、閉じた防音カバーの内側）。 |
| `src/js/renderQuality.js` | 約323行 | 画質4段階（極低画質/軽量/標準/高画質）と描画パイプライン。画質ごとに省略する部品の大きさも定義。V26 で、止まった後に下げた画質の引き継ぎと、描き方の種類（`getForm`）を追加。 |
| `src/js/gpuPrepare.js` | 約291行 | V26 描画装置への送り込み（描画プログラム・形状・画像）と手放しを小分けにする。ライン切替・画質変更・描画装置の復帰の直後に動く。 |
| `src/js/sceneManager.js` | 約345行 | Three.jsシーン、照明、注視点に追従する影、カメラ移動、描画省略の呼び出し（`setCullingScope`）。V26 で、描画先の大きさを変えた直後に黒くしない処理（`fillBlank`）を追加。 |
| `src/js/models/machineKit.js` | 約453行 | V6 機械の共通部品（拡縮マンドレル・先端支持・減速機・シリンダー等）。 |
| `src/js/models/coilHandlingKit.js` | 約578行 | V6 コイル搬送の共通部品（多段昇降コイルカー・ピット・ウォーキングビーム・Cフッククレーン・シャトル台車）。 |
| `src/js/models/beltWrapperKit.js` | 約394行 | V6 ベルトラッパー（抱込みアーム・プーリー・無端ベルト）。 |
| `src/js/models/stripPathKit.js` | 約477行 | 帯鋼の経路計算（ロール巻付き・接線）と帯鋼メッシュ。払出しレーンの先端・尾端を長さの割合で表す `createPayoffLane`。 |
| `src/js/models/entryTableKit.js` | 約240行 | V29 PLTCM・CGL共用の入側の通板テーブル（区間の計算 `entryTableSpans`）と、溶接ループの押上げロール。 |
| `src/js/models/entryMergeKit.js` | 約185行 | V14 PLTCM・CGL共用の入側合流部（合流ロール・案内板・溶接機前後のループ・クランプロール・帯鋼）。 |
| `src/js/models/weldMarkKit.js` | 約194行 | V14 溶接点の札と位置の計算、前後の板の色分け（PLTCM・CGL共用）。 |
| `src/js/models/buildingBuilder.js` | 約243行 | ZRM の地下室・床・鉄骨・2F運転室。外や上から見る時は手前の柱と屋根梁を隠す（`updateView`）。 |
| `src/js/models/millStandBuilder.js` | 約523行 | モノブロック/分割ハウジング切替、20段ロール、1st IMRシフト、圧下/AS-U、スプレー、前面扉。 |
| `src/js/models/entryAndReelsBuilder.js` | 約496行 | V6 ZRM のPOR/LTR/RTR（拡縮マンドレル・先端支持・押えロール・ストリッパー）、口出し、ピット走行コイルカー、ベルトラッパー、スリーブ挿入装置。 |
| `src/js/models/zrmBenderShearBuilder.js` | 約140行 | V8 ZRM ペイオフリール出口のベンディングロール（3本）と、ミル前後のシャー（切り端の落下を含む）。 |
| `src/js/models/zrmLineUnitsBuilder.js` | 約221行 | V6 ZRM ミル前後の計測器・形状計ロール・デフレクターロール・ワイパー。 |
| `src/js/models/rollChangerBuilder.js` | 約210行 | V6 ZRM ロール組替台車（走行・横移動・抽出フォーク）、レール、新旧ロールラック。 |
| `src/js/models/driveSystemBuilder.js` | 約146行 | 4軸スピンドル、ピニオンスタンド、主電動機、リール駆動系を構築。 |
| `src/js/models/utilitySystemsBuilder.js` | 約220行 | 地下B1F配置の油圧装置（HPU・サーボ弁台・補助弁台）・クーラント装置（2槽タンク・ポンプ・濾過・熱交換器）、1F貫通ライザー配管、ヒューム排気設備を構築。 |
| `src/js/models/coilAndStripBuilder.js` | 約252行 | 渦巻きテクスチャ付き動的コイル、板形状（耳波・中伸び・平坦）の3D波形変形対応メッシュストリップ、進行方向矢印を構築。 |
| `src/js/models/zrmDetailBuilder.js` | 約364行 | V5 ZRM詳細設備（偏心調整・スラスト受け・通板ガイド・油圧マニホールド・点検歩廊・オイルパン・スピンドル支持・通風・潤滑・ブレーキ・操作デスク・ロール保管）。 |
| `src/js/models/pltcmFloorBuilder.js` | 約171行 | V6 PLTCM の1F床（ピット開口）・地下。 |
| `src/js/models/pltcmEntryUnitsBuilder.js` | 約99行 | V6 PLTCM 入側（クレーン・コンベヤ・バンドカッター・横行台車・コイルカー・上下リール・シャー・溶接機）。 |
| `src/js/models/facilityBuilder.js` | 約734行 | 両ライン共用の建屋外装、配管ラック、CO2消火、安全柵・標識、コイルヤード、作業員、シャトル台車の出入口。 |
| `src/js/models/pltcmEntryAndPicklingBuilder.js` | 約292行 | PLTCM ブライドル・地下ルーパー・テンションレベラー・酸洗槽・ノッチャー・トリマー・運転室。 |
| `src/js/models/pltcmTcmBuilder.js` | 約509行 | V6 PLTCM 6Hi 5スタンド本体・防音カバー・シャッター・主電動機・組替台車・クーラント。 V10でウェッジとロッカープレートを作り直し。 |
| `src/js/models/pltcmMillAndDeliveryBuilder.js` | 約557行 | V6 PLTCM シャー・押えロール・カローゼル・ベルトラッパー・出側コイルカー・検査リール/検査台・出側コンベヤ・クレーン・運転室。 V10で払出側が高いカローゼル、下から巻くラッパー、安全ドアの開閉条件へ変更。 |
| `src/js/models/pltcmCarouselDoorBuilder.js` | 約143行 | V10 カローゼルの安全ドア（ラッパー側・コイルカー側の引き戸、固定柵、表示灯）。 |
| `src/js/models/beltWrapperLiftKit.js` | 約224行 | V22 PLTCM の昇降式ベルトラッパー。真下のピットから縦に上がり、左右のアームで抱き込む。 |
| `src/js/models/reelThreadKit.js` | 約288行 | V27 リールまわりの通板装置（ZRM・CGL共用）。デフロールの軸で振れる通板テーブル `createThreadTable`、コイルの太さに合わせて当たるスナバーロール `createSnubArm`、磁石入りベルトのマグネットガイド `createMagnetArm`、板の傾きの計算 `reelStripAngle`。 |
| `src/js/models/pltcmSleeveBuilder.js` | 約289行 | V27 PLTCM のスリーブ挿入装置（ラック・フィーダー・供給台車・クランプ・プッシャー）と、コイルに付けるスリーブ `addCoilSleeve`。順番違いの操作を受け付けない連動もここにある。 |
| `src/js/models/entryShearKit.js` | 約261行 | V23 PLTCM・CGL共用の入側2段シャーと、屑の搬出（落とし板・ガイド・ベルトコンベヤ・スクラップバケット）。 |
| `src/js/models/photoCellKit.js` | 約116行 | V22 PLTCM・CGL共用の PHOTO CELL 9か所の造形と、板の有無の判定。 |
| `src/js/models/pltcmTcmDetailBuilder.js` | 約223行 | TCM詳細設備（チョック・ベンディング・HAGC・スタンド間ガイド・減速機・電動機冷却・ヘッダー・歩廊・ろ過装置）。 |
| `src/js/models/pltcmProcessDetailBuilder.js` | 約337行 | 入側・酸洗・出側の詳細設備（ブレーキ・レーザー発振器・ウインチ・CPC・酸循環・リンス・酸貯槽・スクラバー・屑搬出・塗油・結束・ラベル）。 |
| `src/js/models/pltcmBuilder.js` | 約498行 | V6 PLTCM全体の統合と操作API。姿勢設定は全て範囲制限付き。シャッター未開時は組替プッシュプラーを制限。 |
| `src/js/simulationEngine.js` | 約1163行 | ZRM の圧延フロー、板形状計算、単独動作、コイル搬送クレーン・台車、尾端抜け、組替後の中断位置からの再開。 V10で巻付け方式の選択 `setReelWinding` を追加し、最終パス後とコイル搬送を `zrmFinishSequence.js` へ分けた。 |
| `src/js/zrmFinishSequence.js` | 約472行 | V10 ZRM の仕上げ工程（分割・小コイル払出し・リワインド・製品払出し）と、クレーン・シャトル台車の動き。 |
| `src/js/zrmGripper.js` | 約223行 | V24 グリッパーの巻付け。上側の溝への差し込み・把持・上へのたわみ・正寸・逆寸・下巻き、コイルの段差の高さ。左右のリールで共用。 |
| `src/js/zrmThreading.js` | 約109行 | V13 ZRM の口出し・通板の時間割。板の先端の位置・速さと、口出しテーブルの昇降・旋回・前後を返す。 |
| `src/js/pltcmEngine.js` | 約343行 | V6 PLTCM運転の状態管理（工程送り・リピート/単発・検査分岐・手動操作）。姿勢の計算は `pltcmSequence.js`。 |
| `src/js/pltcmSequence.js` | 約689行 | V6 PLTCM の工程ごとの姿勢計算（圧延・組替）。同じ進捗には必ず同じ姿勢を返す。 |
| `src/js/interactionManager.js` | 約338行 | 3Dクリック選択、ラベル、選択強調と他機器の減光、階層別の自動透過、前面扉の透過。 |
| `src/js/uiController.js` | 約890行 | V7 画面全体のまとめ役。機器一覧と検索、視点、透過の自動復帰、工程の操作、ライン切替時の入替え。 |
| `src/js/main.js` | 約375行 | 起動とライン定義（`LINES`）。ライン切替 `switchLine`、CGLの初回構築、直前のラインの記憶、描画装置の復帰、描画の準備の進行（`pump`）、描画ループ。 |
| `src/js/sessionResume.js` | 約183行 | V13 続きからの再開。工程・視点・運転条件・見学と学習の場所（V21）をタブ内に記録し、検査してから戻す。続けて落ちた回数も数える。 |
| `src/js/gpuGuard.js` | 約55行 | V13 描画装置の停止と復帰の見張り。戻らない時はページを読み直す。 |
| `src/js/gpuRelease.js` | 約57行 | V21 使っていないラインの形状と画像の一覧を作る（`listGpu`）。手放すのは `gpuPrepare.js` が小分けに行う（V26）。その場ですべて手放す `releaseGpu` もある。 |
| `src/data/cglEquipmentData.js` | 約319行 | V7 CGL 8エリアマスターデータ（解説・諸元・視点・単独動作）。 |
| `src/data/cglProcessData.js` | 約71行 | V7 CGL 8工程（V18で「溶接点の通過」を追加）と調質圧延機ロール組替3工程、14視点。 |
| `src/data/tourData.js` | 約92行 | V20 全体の地図、見学モードの説明48か所（視点・工程・機器の組）、次に見るラインの順。 |
| `src/data/lessonData.js` | 約152行 | V20 学習モードの教材43か所（説明・機器・注意点・式・関係する制御）と、通し見学の順 `COURSE`。 |
| `src/data/lessonUtilityData.js` | 約151行 | V22 学習の教材の追加25か所（5ラインの、モーター側・油圧と地下・電気室1階・2階・運転室）。`Z.LESSONS` の後ろへつなぐ。 |
| `src/data/focusData.js` | 約199行 | V22 工程ごとに追う機器の順（`FOCUS_SHOTS`）と、隠れやすい機器を見る向き（`EQ_LOOK`）。V23 視点を止める機器（`FOCUS_SPIN`）。 |
| `src/data/unitData.js` | 約66行 | V20 単位の変換15種類の係数と `Z.units.convert`。 |
| `src/data/glossaryData.js` | 約209行 | V20 用語集126語（V25 で英語名と、鉄鋼の設備の略称25語を追加）、用語の検索・言い換えと、文の中から用語を探す `findTerms`。 |
| `src/data/areaEnglishData.js` | 約66行 | V25 機器一覧の区分の英語名。機器の英語名は、各機器データの `enName`。 |
| `src/data/easyTextData.js` | 約211行 | V20 主要機器と全工程のやさしい説明。 |
| `src/data/safetyData.js` | 約75行 | V20 危険11種類、機器と危険の対応、安全の基本。 |
| `src/js/theoryModels.js` | 約403行 | V20 理論式の計算（圧延・張力・電動機）と式の説明。画面は持たない。 |
| `src/js/controlModels.js` | 約516行 | V20 制御のしくみの計算と説明（張力・板厚・形状・めっき付着量・流量・温度）。画面は持たない。 |
| `src/js/uiTheory.js` | 約502行 | V20 理論式と制御の画面（つまみ、結果、グラフ、関係表、式の組版、制御の輪の図）。渡すページの一覧で中身が変わる。 |
| `src/js/uiTour.js` | 約313行 | V20 見学と学習の進行（1ライン・通し・授業、ラインの移動、自動送り、札の高さ合わせ）。V21 今の場所の取出し `getPlace` と続き `resume`。 |
| `src/js/focusCoils.js` | 約41行 | V23 台車に載るコイルの場所。視点が車体ではなくコイルを追うために使う。 |
| `src/js/focusFollow.js` | 約360行 | V22 動作箇所を追う視点。カット割りに沿って、動いている部品や溶接点へカメラを寄せて付いていく。手で動かすと止まる。 |
| `src/js/uiSafety.js` | 約84行 | V20 危険な場所の札を3D画面へ重ねる。 |
| `src/js/uiLearn.js` | 約365行 | V20 「学ぶ」メニューのまとめ役。見学・学習モードの切替、地図・用語集・安全の画面、説明の文の切替、機器詳細への追加部品。 |
| `src/js/uiUnits.js` | 約86行 | V20 単位の変換の画面（入力欄と早見表）。 |
| `src/data/uiProfileData.js` | 約182行 | V7 ラインごとの画面設定（工程の短い名前と視点、運転モニタの項目）。 |
| `src/js/cglEngine.js` | 約294行 | V7 CGL 運転の状態管理（SPM・レベラーの使う・使わない、工程送り、GI/GA切替、組替、単独動作）。 |
| `src/js/cglSequence.js` | 約621行 | V7 CGL の工程ごとの姿勢計算。同じ進捗には必ず同じ姿勢を返す。 |
| `src/js/entryPayoff.js` | 約190行 | V14 PLTCM・CGL共用の入側の時間割（尾端切断→通板→次の先端→突合せ）と、ペイオフリールの残量計算。 |
| `src/js/entryPrep.js` | 約53行 | V22 PLTCM・CGL共用の入側の前詰め。尾端の切断後すぐに次のコイルを装入・口出しし、DEFロールの手前で待たせる。 |
| `src/js/stripFlow.js` | 約184行 | V18 板の速度の積算。溶接点・ルーパー・残量・巻取量を1つの式から出し、全工程を先に表にして、どの時刻でも同じ値を返す。 |
| `src/js/pltcmFlow.js` | 約182行 | V18 PLTCMの速度の決め方（速度の上限、レベラー・トリマー・圧延機の前の減速）。 |
| `src/js/cglFlow.js` | 約122行 | V18 CGLの速度の決め方（めっき250 m/min一定、溶接点のSPM通過時の減速、3つのルーパー、入側・出側の停止と取り戻し）。 |
| `src/js/cglExitCut.js` | 約76行 | V24 CGL出側シャーの3種類のカット（分割・オフゲージ・サンプル）の時間割と説明文。V25 で60 m/minの走間カット（刃の台の動き、切れ端の滑り）に変更。 |
| `src/js/sequenceKit.js` | 約100行 | V7 工程計算の共用関数（補間、クレーン動作、払出し帯鋼の先端・尾端 `payoffStrip`）。 |
| `src/js/uiMonitor.js` | 約158行 | V7 運転モニタ。項目は `uiProfileData.js` から組み立てる。 |
| `src/js/uiDetailPanel.js` | 約138行 | V7 機器詳細と単独動作。文字はHTMLとして解釈させない。 |
| `src/js/uiPreferences.js` | 約120行 | V7 配色の切替、移動・拡大の速さ（V19）、表示設定メニュー、操作方法、キーボード操作。 |
| `src/js/nameLang.js` | 約64行 | V25 機器名と用語の言語（日本語・英語）。名前を画面へ出す所は、必ずここを通す。 |
| `src/js/fuzzySearch.js` | 約150行 | V25 あいまい検索。全角半角・カナ・長音などの違いをならし、見つからない時だけ打ち間違いを許す。機器一覧と用語集で共用。 |
| `src/js/models/lineUnitsKit.js` | 約842行 | V7 連続ライン共用の機械（ペイオフリール、シャー、溶接機、ブライドル（4本・2本とスナバーロール）、トリマー、運転室など）。 |
| `src/js/models/coilTransferKit.js` | 約260行 | V7 コイル搬送一式（横行台車、コイルカー、コンベヤ、バンドカッター）。PLTCM・CGL共用。 |
| `src/js/models/millRollKit.js` | 約171行 | V7 圧延ロール・軸受箱・ロール組替台車。PLTCM・CGL共用。 |
| `src/js/models/pushPullerCarKit.js` | 約222行 | V18 PLTCMのロール組替台車（ピット内を走る本体、4段レール、プッシュプラー、フック、サイドシフト）。 |
| `src/js/models/floorPlateKit.js` | 約100行 | V18 ミル前の昇降式フロアプレート（床板、押上げ腕、シリンダー）。 |
| `src/js/models/verticalLooperKit.js` | 約175行 | V7 縦型ルーパー（鉄塔・昇降台車・帯鋼の貯蔵計算）。 |
| `src/js/models/zrmLogisticsBuilder.js` | 約92行 | V7 ZRM のコイル搬送クレーン2基とシャトル台車2台。 V10で小径コイルとスリーブ付きコイルに対応。 |
| `src/js/models/cglMaterials.js` | 約123行 | V7 CGL 専用の材質（溶融亜鉛、めっき鋼板、赤熱した帯鋼など）。 |
| `src/js/models/cglFloorBuilder.js` | 約142行 | V7 CGL の床・地下・建屋鉄骨。 |
| `src/js/models/cglEntryBuilder.js` | 約176行 | V7 CGL 入側（リール2段、シャー、溶接機、入側縦型ルーパー）。 |
| `src/js/models/cglCleaningBuilder.js` | 約286行 | V7 CGL 洗浄部（アルカリ浸漬、ブラシ、アルカリ電解、リンス、乾燥）。 |
| `src/js/models/cglFurnaceBuilder.js` | 約311行 | V7 CGL 縦型焼鈍炉。 |
| `src/js/models/cglCoatingBuilder.js` | 約493行 | V7 CGL 亜鉛ポット、エアナイフ、合金化炉、冷却塔、水冷槽。 |
| `src/js/models/cglFinishingBuilder.js` | 約416行 | V7 CGL 調質圧延機と組替台車、テンションレベラー、ロールコーター、中間・出側の縦型ルーパー。 |
| `src/js/models/cglDeliveryBuilder.js` | 約432行 | V7 CGL 出側（トリマー、縦型検査台、オイラー、シャー、固定リール2基、搬出）。 |
| `src/js/models/cglSampleKit.js` | 約162行 | V24 サンプル検査台（吸着搬送機、可動案内板、検査灯、検査員2人、切り出した板、切れ端）。 |
| `src/js/models/cglUtilityBuilder.js` | 約151行 | V7 CGL 運転室・地下設備。 |
| `src/js/models/cglFacilityBuilder.js` | 約133行 | V7 CGL 建屋外装と共通設備。 |
| `src/js/models/cglBuilder.js` | 約298行 | V7 CGL 全体の統合と操作API。 |
| `src/data/electricalPartsData.js` | 約201行 | V9 盤の種類（大きさ・電圧・つながるケーブル）、盤の部品の名前と役割、部屋・HMI端末・ケーブル区分の解説。 |
| `src/data/electricalData.js` | 約302行 | V9 5棟の盤の並びと、そこから作る機器データ・視点。`lineLayout.js` の後に読み込む。 |
| `src/js/uiElecPanel.js` | 約181行 | V9 電気室の案内バーと、機器詳細の「盤の中身」（扉の開閉・部品の一覧と役割）。 |
| `src/js/models/elecFaceAtlas.js` | 約269行 | V9 盤と部品の表面の絵柄（銘板・計器・モジュール・ケーブル札）を1枚にまとめた生成テクスチャ。 |
| `src/js/models/elecPartsKit.js` | 約479行 | V9 盤内部品の造形（PLC・I/O・リレー・電源・遮断器・ヒューズ・端子台・ダクト・配線）。 |
| `src/js/models/elecPowerPanels.js` | 約356行 | V9 受変電・ドライブ・低圧の盤の中身。 |
| `src/js/models/elecControlPanels.js` | 約195行 | V9 PLC・I/O・リレー・計算機・計装・電源の盤の中身。 |
| `src/js/models/elecCabinetKit.js` | 約298行 | V9 盤の外箱と扉の開閉、クリック位置からの部品の特定。 |
| `src/js/models/elecCableKit.js` | 約259行 | V9 電圧の区分ごとのケーブルトレイと配線。 |
| `src/js/models/elecHmiKit.js` | 約187行 | V9 HMI端末と、運転状態を映す4種類の画面。 |
| `src/js/models/elecRoomBuilder.js` | 約458行 | V9 電気室棟（建屋・階段・空調・消火）と、表示の切替・選択・照明のまとめ役。 |
| `src/data/steelEquipmentData.js` | 約212行 | V11 製銑・製鋼 7エリア・82機器のマスターデータ（電気室の124機器は `electricalData.js`）。 |
| `src/data/steelProcessData.js` | 約52行 | V11 製銑・製鋼 10工程と12視点。 |
| `src/data/hsmEquipmentData.js` | 約217行 | V11 熱延の機器マスターデータ。 |
| `src/data/hsmProcessData.js` | 約63行 | V11 熱延 7工程・ロール組替3工程と13視点。 |
| `src/js/keyTrackKit.js` | 約69行 | V11 時刻と値の表から滑らかな動きを作る共用関数（`track`/`cruise`/`timeline`）。 |
| `src/js/hotLineEngine.js` | 約171行 | V11 製銑・製鋼と熱延で共用する運転の状態管理（工程送り・組替・単独動作）。 |
| `src/js/steelSequence.js` | 約441行 | V11 製銑・製鋼の工程ごとの姿勢計算と、単独動作の安全連動。 |
| `src/js/hsmSequence.js` | 約539行 | V11 熱延の工程ごとの姿勢計算（体積一定の板厚・板長、通板、水冷、巻取り）。 |
| `src/js/models/hotMetalKit.js` | 約682行 | V11 赤熱・溶融した材料の色、湯面、流れ、煙、ローラーテーブル、天井クレーン、機側の制御盤。 |
| `src/js/models/hotMillKit.js` | 約308行 | V11 熱間圧延機のスタンド・ロール・駆動部。 |
| `src/js/models/steelCokeBuilder.js` | 約329行 | V11 コークス炉・装炭車・押出機・ガイド車・消火電車・消火塔。 |
| `src/js/models/steelBlastFurnaceBuilder.js` | 約511行 | V11 高炉・熱風炉・原料搬送・出銑場・溶銑台車。 |
| `src/js/models/steelConverterBuilder.js` | 約426行 | V11 溶銑予備処理・転炉・取鍋・真空脱ガス。 |
| `src/js/models/steelCasterBuilder.js` | 約364行 | V11 連続鋳造機・切断機・スラブ搬出。 |
| `src/js/models/steelFacilityBuilder.js` | 約162行 | V11 製銑・製鋼の床・建屋・運転室・共通設備。 |
| `src/js/models/steelBuilder.js` | 約42行 | V11 製銑・製鋼全体の統合。 |
| `src/js/models/hsmFurnaceBuilder.js` | 約321行 | V11 スラブヤード・加熱炉・抽出機。 |
| `src/js/models/hsmRoughingBuilder.js` | 約153行 | V11 デスケーラー・粗圧延機・クロップシャー。 |
| `src/js/models/hsmFinishingBuilder.js` | 約231行 | V11 仕上圧延機7基・ルーパー・ロール組替装置。 |
| `src/js/models/hsmCoilerBuilder.js` | 約365行 | V11 水冷・地下巻取機2基・コイルカー・コンベヤ・結束機。 |
| `src/js/models/hsmFloorBuilder.js` | 約83行 | V11 熱延の床・ピット。 |
| `src/js/models/hsmFacilityBuilder.js` | 約120行 | V11 熱延の建屋・運転室・共通設備。 |
| `src/js/models/hsmBuilder.js` | 約123行 | V11 熱延全体の統合。 |
| `src/js/models/pltcmShearUnitsBuilder.js` | 約89行 | V11 PLTCM のシャー前ピンチロールと、ミル入側のピンチロール・ギロチンシャー。 |
| `src/data/fluidEquipmentData.js` | 約120行 | V12 追加機器18点の解説（油圧・空圧、位置センサー、TCMの保護装置、WPD）。 |
| `src/js/millMonitorKit.js` | 約381行 | V12 運転室の圧延モニター4画面。運転状態から板厚・速度・動力・ギャップを計算して描く。 |
| `src/js/uiWeldTracker.js` | 約84行 | V12 溶接点が今どこにあるかを示す画面下の帯。 |
| `src/js/weldFollow.js` | 約59行 | V14 溶接点を追う視点。 |
| `src/js/models/hydraulicKit.js` | 約407行 | V12 油圧・空圧の共通部品（配管と流れ、シリンダー、ポンプ、弁台、空圧源、各種センサー）。 |
| `src/js/models/pltcmFluidPowerBuilder.js` | 約171行 | V12 PLTCM の高圧・低圧・空圧の配管と、位置センサー。 |
| `src/js/models/millFluidPowerBuilder.js` | 約289行 | V12 ZRM・CGL調質圧延機・熱延の高圧・低圧・空圧の配管と、位置センサー。 |
| `src/js/models/pltcmTcmGuardBuilder.js` | 約184行 | V12 TCM のコブルガード・ロールクランプ・BURバランス・スプラッシュガード。 |
| `src/js/models/pltcmLooperBuilder.js` | 約196行 | V12 PLTCM の横長ルーパー3基とスイングアーム。 |
| `src/js/models/stripGuideKit.js` | 約253行 | V12 CPC（板の蛇行修正）・WPD（溶接点検出器）・PLTCMのトリマー運転室。 |
| `src/js/models/weldSparkKit.js` | 約182行 | V12 レーザー溶接の火花・光・蒸気。 |
| `src/js/linePaint.js` | 約64行 | V15 ラインごとの塗装色。V16 で製銑・製鋼と、熱間ラインの煤と錆の汚れを追加。 |
| `src/js/zrmInterleave.js` | 約108行 | V15 ZRM の合紙の計算（紙ロールの残量・交換・昇降台での補充）。 |
| `src/js/models/zrmInterleaveBuilder.js` | 約391行 | V15 合紙装置の3Dモデル（紙ロール・案内ロール・旋回クレーン・昇降台）。V23 紙を板とコイルのすき間へ導く可動ガイド。 |
| `src/js/models/zrmSignalLampBuilder.js` | 約49行 | V15・V30 ZRM ミル正面の信号灯（旧 `zrmPendantBuilder.js`。操作盤はV30で撤去）。 |
| `src/js/models/operatorRoomKit.js` | 約253行 | V30 運転室の透過、操作デスクのボタン、通信箱、光ケーブル（5ライン共用）。 |
| `src/js/models/fieldPanelKit.js` | 約168行 | V30 現場の機側操作盤とリモートI/O盤（5ライン共用）。 |
| `src/js/models/motorLubeBuilder.js` | 約98行 | V30 大型モーターの軸受給油装置（ZRM・PLTCM）。 |
| `src/js/models/elecCoolingKit.js` | 約42行 | V30 大容量ドライブの純水冷却装置の配管。 |
| `src/js/models/reelPhotoKit.js` | 約90行 | V30 コイル装入用の PHOTO CELL（高さ・幅・奥行き）。 |
| `src/js/models/stripBreakKit.js` | 約147行 | V30 板破断の造形（折れ重なり・切れた端・屑箱）。 |
| `src/js/stripBreak.js` | 約119行 | V30 板破断の進行（段階・速度・張力・元の工程への復帰）。 |
| `src/js/stopLog.js` | 約103行 | V30 停止の記録と、画面を離れていた時間の見張り。画面は `uiStopLog.js`（約64行）。 |
| `src/js/theoryDriveModels.js` | 約154行 | V30 モーターの加減速トルク・トルク電流の計算。 |
| `src/js/uiSystemMap.js` | 約105行 | V30 システム構成図の画面。 |
| `src/js/models/pltcmPhotoUnitsBuilder.js` | 約200行 | V15 PLTCM の酸洗槽カバー、溶接部の熱処理・検査装置、圧延機出側の防音カバー。 |
| `src/js/models/accessKit.js` | 約85行 | V15 階段・歩廊・階段塔の共通部品。 |
| `src/js/models/cglPhotoUnitsBuilder.js` | 約145行 | V15 CGL の炉の鉄骨・歩廊と、入側の渡りデッキ。 |
| `src/js/models/mistKit.js` | 約107行 | V15 水煙・湯気の共通部品（点の集まり1つで描く。画質に合わせて止める）。 |
| `src/js/models/hsmPhotoUnitsBuilder.js` | 約64行 | V15 熱延の巻取機まわりの歩廊と駆動機。 |
| `src/js/models/hsmMillDressBuilder.js` | 約135行 | V16 熱延の圧延機まわり（仕上の歩廊と縦配管、粗の歩廊・階段・機側盤・柵、溝付き鋼板の床）。 |
| `src/js/models/steelDressBuilder.js` | 約128行 | V16 製銑・製鋼の外まわり（高炉の送風支管、転炉の耐熱壁と炉口の地金、二次冷却室と出口フード）。 |
| `src/data/photoEquipmentData.js` | 約111行 | V15・V16 追加機器15点の解説・視点・単独動作。 |
| `src/data/electricEquipmentData.js` | 約90行 | V30 追加機器24点（軸受給油・PHOTO CELL・通信箱・光ケーブル・RIO・操作盤）の解説・視点。 |
| `src/data/lessonElectricalData.js` | 約139行 | V30 電気・制御の授業（5ライン各11か所）。 |
| `src/data/systemMapData.js` | 約84行 | V30 システム構成図の段（LEVEL 3〜0）と、該当する機器。 |
| `src/data/stripBreakData.js` | 約38行 | V30 板破断の段階・秒数・説明・視点。 |
| `src/data/entryTableEquipmentData.js` | 約70行 | V29 入側の通板テーブル・ループ押上げロール（PLTCM・CGL 各2）の解説・視点・単独動作。 |
| `src/data/reelGuideEquipmentData.js` | 約99行 | V27 リールまわりの追加機器13点（ZRM 4・PLTCM 5・CGL 4）の解説・視点・単独動作。 |
| `src/js/viewControls.js` | 約530行 | V17 視点の操作（つかんだ場所を中心に回転、平行移動、カーソルの向きへ拡大、2本指、歩く視点）。V19 で移動と拡大の量を画面全体の奥行きから決めるように変更。 |
| `src/js/viewTools.js` | 約94行 | V17 3D画面の右端の補助ボタン（前の視点へ戻る・歩いて見る・拡大・縮小）と視点の記録。 |
| `src/js/pickKit.js` | 約164行 | V17 3D画面のどの部品を指しているかを速く調べる当たり判定。 |
| `src/js/materialStates.js` | 約116行 | V17 機器を選んだ時の強調・減光と、材質の共有。1部品だけ見た目を変える時の `privateMaterial`、減光の材質を先に得る `dimOf`（V26）。 |
| `src/js/manualInput.js` | 約31行 | V17 ZRM・PLTCM の単独動作で受け付ける項目と値の範囲の検査。 |

---

## 3. テスト関連ファイル (`test/`)

| ファイルパス | 機能要約 |
| :--- | :--- |
| `test/test_runner.html` | 実アプリ `src/index.html` を埋め込み、正常系・異常系全テストをブラウザ上で実行・可視化する再利用可能なテストランナー。 |
| `test/test_suite.js` | 想定テスト＋想定外テストを定義した自動テストスイート。 |
| `test/test_suite_v7.js` | V7 追加分（CGL、工程の推移、ライン切替、画面操作）22件。`test_suite.js` から呼ばれる。 |
| `test/test_suite_v8.js` | V8 追加分（4本ブライドルと板の高さ、ZRMのベンディングロール・シャー、縦型検査台）14件。`test_suite.js` から呼ばれる。 |
| `test/test_suite_v9.js` | V9 追加分（電気室棟、盤の中身、ケーブル、HMI端末、案内バー）15件。`test_suite.js` から呼ばれる。 |
| `test/test_suite_v10.js` | V10 追加分（カローゼルと安全ドア、ウェッジ、ルーパー視点、ZRMの分割・リワインド・巻付け方式）13件。`test_suite.js` から呼ばれる。 |
| `test/test_suite_v11.js` | V11 追加分（製銑・製鋼、熱延、PLTCMの自動公転・ピンチロール・入側シャー）17件。`test_suite.js` から呼ばれる。 |
| `test/test_suite_v12.js` | V12 追加分（油圧・空圧、保護装置、ルーパー、自動行程、圧延モニター、火花、熱延の光）20件。`test_suite.js` から呼ばれる。 |
| `test/test_suite_v13.js` | V13 追加分（続きからの再開、描画装置の復帰、極低画質、ZRMの口出し）14件。 |
| `test/test_suite_v14.js` | V14 追加分（ZRMの下巻き・先端の曲げ直し・左右払出し、PLTCM/CGLの尾端切断・ループ・コイル径、溶接点の強調と追従）16件。 |
| `test/test_suite_v15.js` | V15 追加分（合紙の選択と交換、操作盤、酸洗カバー、溶接部の処理、出側カバー、鉄骨と歩廊、水煙と画質、動画との照合）20件。 |
| `test/test_suite_v16.js` | V16 追加分（圧延機の歩廊と組替の通り道、送風支管、耐熱壁、二次冷却室、塗装と描画負荷）13件。 |
| `test/test_suite_v17.js` | V17 追加分（視点の操作、当たり判定、材質の共有、操作中の軽量化、カローゼルの割込み、単独動作の入力検査）16件。 |
| `test/test_suite_v18.js` | V18 追加分（板の速度、溶接後の発進、レベラー通過、防音カバー、組替台車、チョックのすき間、フロアプレート）16件。 |
| `test/test_suite_v19.js` | V19 追加分（ホイールと平行移動の感度、手前の機器・細い物、往復、速さの設定、移動の限界）12件。 |
| `test/test_suite_v20.js` | V20 追加分（理論式、制御のしくみ、全体の流れ、見学・学習モード、用語集、単位の変換、やさしい説明、安全の説明）32件。 |
| `test/test_suite_v21.js` | V21 追加分（止まった後・閉じた後の見学と学習の続き、描画装置からの手放し）12件。 |
| `test/test_suite_v22.js` | V22 追加分（動作箇所を追う視点、裏方の設備の授業、入側の前詰め、PHOTO CELL、昇降式ベルトラッパー）22件。 |
| `test/test_suite_v23.js` | V23 追加分（回るリールの視点固定、コイルの追尾、装入の順、2段シャーと屑、グリッパー、合紙のガイド、追う設定の復活）20件。 |
| `test/test_suite_v24.js` | V24 追加分（グリッパーと段差、口出しの向き、3種類のカット、サンプル検査台、入側から順に追う視点）16件。 |
| `test/test_suite_v25.js` | V25 追加分（PLTCMの追う順、中間ルーパーと速度、SPM・TLVの切替、走間カット、ブライドルとスナバー、ASC、英語名、あいまい検索、設備の略称）16件。 |
| `test/test_suite_v26.js` | V26 追加分（送り込みと手放しの小分け、描画先を作り直さないこと、軽い画質の引き継ぎ、黒くしないこと）11件。 |
| `test/test_suite_v27.js` | V27 追加分（通板テーブル、スナバーロール、マグネットガイド、スリーブ挿入装置）15件。 |
| `test/test_suite_v28.js` | V28 追加分（隠したラインの計算、仕上圧延機の視点）2件。 |
| `test/test_suite_v29.js` | V29 追加分（入側の通板テーブル、センサーの光の通り道、ループ押上げロール、熱延の抽出の視点）6件。 |
| `test/test_suite_v30.js` | V30 追加分（STD表記、運転室の透過とデスク、板破断、加減速、光ケーブル、構成図、電気学習、停止の記録）13件。 |
| `test/run_tests.ps1` | 静的チェックおよび自動テスト実行用のPowerShellスクリプト。`-TargetDir public` で配布版を試験する。 |
| `test/test_results.md` | テスト実施結果および検出バグの原因・対策・再発防止記録。 |

---

## 4. 配布・マニュアル関連ファイル (`public/`・`doc/`)

| ファイルパス | 機能要約 |
| :--- | :--- |
| `public/` | `src/` と同一構成の完全オフライン単体起動パッケージ。 |
| `public/README.md` | 配布パッケージ同梱の利用ガイドと、Three.js のライセンス全文。 |
| `build_public.ps1` | `src/` を検査して `public/` へ出力する。Windows標準のPowerShellだけで動く。`-Test` を付けると配布版の全件テストも行う。 |
| `doc/user_manual.md` | 開発者・運用者向けの操作および再テスト手順マニュアル。 |

---

## 5. 更新履歴
- 2026-12-11: 初版作成（V1実行・テスト・配布フェーズ完了）
- 2026-12-12: V2 大規模改修（要件①〜⑭対応：建屋4階層・69機器分解・2種ハウジング・単独動作確認・板形状3D/プロファイル・分離スプレー等）実行フェーズ完了に伴い更新
- 2026-12-12: V2 テストフェーズ（全23件合格・バグ修正記録）および配布フェーズ（`public/` V2パッケージ・マニュアル更新・オフライン起動確認）完了に伴い更新
- 2026-12-12: V3 リアル工場ビジュアル・PBR質感刷新（PBR粗さ/バンプマップ・HDR風環境反射・重厚工業塗装色・4096シャドウ・接地影・フランジ/手すり）実行→テスト（23件全合格）→配布完了に伴い更新
- 2026-12-12: V4 精密CAD造形（H形鋼・トラス・ボルトフランジ・ピローブロック・冷却フィンモーター・バルブ/圧力計・4点ドッグラッチ等）＆現実速度チューニング（1.0x実周速/S字加減速・5x/10x倍率追加）実行→テスト（23件全合格）→配布・GitHub push完了に伴い更新
- 2026-12-16: PLTCM実機CAD精密化第2弾（47機器・3運転室[入側/トリマー/TCM手前Z=+13.2]・5STD個別長ストローク組替台車＆縦型シャッター開放・溶接機前後離隔＆溶接前入出U字ループ・全ライン/全ルーパー完全連続帯鋼・TR対面検査台＆直交WB＆間欠抜取検査分岐）→テスト（30件全合格）→配布・GitHub push完了に伴い更新
- 2026-12-16: PLTCMフォトリアル外観＆断面忠実再現改修（参考画像4枚＋Primetals PLTCM準拠：角R光沢シルバーグレーTCM防音エンクロージャー＆5連蛇腹ロールアップシャッター、HYROP-F、iBox酸洗油圧蓋開閉アーム＆フランジ循環配管、工業グリーン架構・天窓スカイライト・エポキシ反射床・赤茶作業区画ペイント）→テスト（30件全合格）→配布・GitHub push完了に伴い更新
- 2026-12-16: PLTCM 5巡総点検・非干渉＆新レイアウト改修（溶接前後上方ループ＋門型ガイド、トリマー水平出側→#6ブライドル直結、全7基ブライドルS字板巻き付け、POR/TR動的接線・スナバー半径追従非干渉、2.20mスパンカローゼル＆オープン頬板4プーリー精密ベルトラッパー、WS正面+Z検査POR/検査台、右側+X流出側WB/クレーン、全47機器細部見直し）→テスト31件全合格に伴い更新
- 2026-12-22: V5 詳細設備47機器追加（ZRM 88機器／PLTCM 75機器）・昼間の実工場表現（色管理是正・面取り・汚れ・追従影・SSAO）・画質3段階切替・テスト43件化と `run_tests.ps1` 修正。`public/` へ反映済み（配布版も43件全合格）
- 2026-12-23: V6 主要機械の造形と配置を実機構造へ全面見直し（座標の一元管理、コイルカー・組替台車・カローゼル・ベルトラッパー・リール・溶接機・6Hiスタンド等の作り直し、シャトル台車、工程の連続化、描画省略）。テスト58件。`public/` へ反映済み（配布版も58件全合格）
- 2026-12-23: V7 CGL（86機器）の追加、PLTCM・ZRMの推移と組替後の再開の見直し、画面の作り直し（黒基調・白基調、ライン別の項目、キーボード操作）。テスト80件。
- 2026-12-24: V7 を `public/` へ反映。配布版でも80件すべて合格。
- 2026-12-24: V8 PLTCM・CGLのブライドルを4本ロール化（板の高さをパスラインに一致）、PLTCMの#5ブライドルをトリマー出側へ移しノッチャー入側を廃止（全6基）、ZRMにベンディングロールと左右シャーを追加、CGLの検査台を縦型に変更。ZRM 91・PLTCM 74・CGL 86＝251機器。テスト94件。
- 2026-12-24: V8 を `public/` へ反映。配布版でも94件すべて合格。
- 2026-12-24: V9 電気室を別棟（地下ケーブル室・1F・中間ケーブル室・2F）へ作り直し。ZRM 1棟、PLTCM・CGLは入側と出側の2棟。盤の扉と中身、電圧別のケーブル、HMI端末、案内バーを追加。ZRM 148・PLTCM 200・CGL 210＝558機器。テスト109件。
- 2026-12-24: V9 を `public/` へ反映。配布版でも109件すべて合格。
- 2026-12-24: V10 PLTCMのカローゼルの高さ差・安全ドア・ウェッジとロッカープレート、ルーパーの視点、ZRMの分割・小コイル払出し・リワインドと巻付け方式の選択を追加。ZRM 148・PLTCM 202・CGL 210＝560機器。テスト122件。
- 2026-12-24: V10 を `public/` へ反映。配布版でも122件すべて合格。
- 2026-12-24: V11 製銑・製鋼（206機器）と熱延（205機器）のラインを追加。PLTCMは、コイルカーが離れてからのカローゼル自動公転、シャー前ピンチロール、ミル入側のギロチンシャーとピンチロールを追加（205機器）。テスト139件。
- 2026-12-24: V11 を `public/` へ反映。配布版でも139件すべて合格。
- 2026-12-25: V12 ミルのある4ラインの油圧を高圧・低圧に分け、油の流れ・シリンダー・位置センサーを追加。PLTCMは、横長ルーパーとスイングアーム、CPC・WPD、ライン真上のトリマー運転室、TCMの保護装置、10工程の自動行程、板の色分けと溶接点の表示を追加。運転室に圧延モニター。熱延は周囲を暗くし、板を厚く表示。ZRM 151・PLTCM 214・CGL 214・熱延 207・製銑・製鋼 206機器。テスト158件。
- 2026-12-25: V12 を `public/` へ反映。配布版でも158件すべて合格。
- 2026-12-25: V13 止まった時の備え（続きからの再開、描画装置の自動復帰）、極低画質、ZRMの口出しの見直し、配布用の出力スクリプトを追加し、`public/` へ反映。`src/`・`public/` とも172件すべて合格。
- 2026-12-25: V14 ZRMの下巻き・先端の曲げ直し・左右払出し、PLTCM/CGLの入側（パスライン・尾端切断・溶接前後のループ・コイル径）、CGLの板と溶接点の強調、溶接点を追う視点を追加し、`public/` へ反映。`src/`・`public/` とも188件すべて合格。
- 2026-12-26: V15 実物の写真・動画との比較。塗装色と質感の見直し、利用者が選んだ追加設備（合紙装置、旋回操作盤、酸洗カバー、溶接部の熱処理・検査、出側カバー、CGLの鉄骨と渡りデッキ、熱延の歩廊と駆動機、水煙、シャトル台車と2段積み）、熱延の湯気の残り方・粗バー先端・冷却水の形。ZRM 154・PLTCM 218・CGL 217・熱延 208機器。テスト207件。
- 2026-12-27: V16 熱延と製銑・製鋼を実物の写真と見比べ、形と質感を見直し。仕上圧延機の歩廊・縦配管・軸受ふた、粗圧延機の減速機・歩廊・機側盤、溝付き鋼板の床、高炉の送風支管と冷却水の環状管、出銑場の機械と床、溶銑台車、転炉の耐熱壁と地金、連続鋳造の二次冷却室。製銑・製鋼 208・熱延 210機器。テスト220件。
- 2026-12-27: V17 視点の操作を作り直し。つかんだ場所を中心に回転、カーソルの場所へ拡大、クリックは選択だけでダブルクリックで近づく、前の視点へ戻る、歩いて見る。材質の共有と当たり判定の見直しで軽くし、視点を動かす間だけ画質を自動で下げる。カローゼルの瞬間移動と、単独動作の入力検査の不足を修正。テスト236件。
- 2026-12-27: V18 板を実際の速さと縮尺で動かすように変更（PLTCM 入側600・酸洗300・トリマー450 m/min、CGL 150 m/min）。溶接後のループ吸収と張力、レベラーの減速通過、出側防音カバーの表示切替、4段レールの組替台車とプッシュプラー、チョックの寸法、ピットと昇降式フロアプレート。PLTCM 219機器。テスト252件。`public/` へ反映済みで、配布版でも252件すべて合格。
- 2026-12-27: V19 ホイールと右ドラッグの感度を見直し。移動量を、カーソルの下の物までの距離ではなく画面全体の奥行き（拡大率）で決め、手前の機器で変わらないようにした。横移動の感度を1.6倍に上げ、細い物で止まらない判定と「移動・拡大の速さ」の設定を追加。`public/` へ反映。`src/`・`public/` とも264件全合格。
- 2026-12-28: V20 教育用の機能を追加。「学ぶ」を見学モード（全体の流れ、5ライン20か所の通し見学と自動送り、ラインごとの見学）と学習モード（ラインごとの授業43か所、張力・板厚・形状・めっき付着量・流量・温度の制御、圧延・張力・電動機の理論式、15種類の単位の変換）に分けた。用語集87語、やさしい説明と専門の説明の切替、安全の説明と危険の札。`public/` へ反映。`src/`・`public/` とも296件全合格。
- 2026-12-28: V21 画面が止まって読み直した後も、見学・学習を同じ場所から続けるようにした。「前回の続きから」を追加。使っていないラインを描画装置から手放し、5ラインを順に見ても載る量が増え続けないようにした。
- 2026-12-28: V22 見学・学習・「工程を追う」の視点が、溶接点や動いている機器へ寄って付いていくようにした。学習にモーター側・地下・電気室・運転室の授業25か所を追加（計68か所）。PLTCMのベルトラッパーを、下から上がる左右アーム式へ変更。PLTCM・CGLの入側を前詰めにし、PHOTO CELL を9か所ずつ追加。PLTCM 221・CGL 218機器。`public/` へ反映。`src/`・`public/` とも330件すべて合格。
- 2026-12-28: V23 回るリールを映す間は視点を固定し、台車ではコイルを追うようにした。リールの装入を、先端支持 → ドラム拡 → 受け台下降の順へ変更（PLTCM・CGL・ZRM）。PLTCM・CGLの入側シャーを縦に並べ、2回ずつ切って、ガイド・ベルトコンベヤ・スクラップバケットで搬出。ZRMのグリッパーに、差し込み・たわみ・正寸・逆寸の確認を追加。合紙に可動ガイドを追加。止まった後の再開で「追う」の設定も戻す。PLTCM 222・CGL 219機器。`public/` へ反映。`src/`・`public/` とも350件すべて合格。
- 2026-12-28: V24 ZRMのグリッパーを上側に直し、上へのたわみ・下巻き・コイルの段差を再現した。ZRM・PLTCM・CGLの口出しを右斜め上へ変え、リールの芯を下げた。CGLの出側に3種類のカットとサンプル検査台を追加し、「工程を追う」を入側から順に説明する形にした。`src/`・`public/` とも366件すべて合格。
- 2026-12-28: V25 PLTCMの「工程を追う」も入側から順にした。CGLはSPMの手前に縦型の中間ルーパーを追加し、炉250・出側最大400 m/min、溶接点のSPM通過時の自動減速、SPM・レベラーを使わない運転、60 m/minの走間カットを追加。全ブライドルの並びを見直し、スナバーロールを追加（PLTCMの#4・#5は2本）。形状制御の表記をASCに統一。機器名と用語の英語表示、英語でも探せるあいまい検索、鉄鋼の設備の略称25語を追加。CGL 222機器。`src/`・`public/` とも382件すべて合格。
- 2026-12-29: V26 3Dの画面が止まる・黒くなることへの対策。描画装置への送り込みと手放しを小分けにし、高画質用の描画の準備も先に済ませ、移動中に描画先を作り直さないようにした。止まった後の軽い画質を次に開いた時も引き継ぐ。案内を小さな札に変えた。テスト393件（想定外159件）。
- 2026-12-29: V27 ZRM・CGLのテンションリールに通板テーブルを追加。ZRMに下側から押さえるスナバーロール、CGLに各リール3個のスナバーロールを追加。CGLのリール（入側・出側）にマグネットガイドを追加。PLTCMの巻取側リールにスリーブ挿入装置（ラック・フィーダー・供給台車・クランプ・プッシャー）と、専用の安全ドアを追加。CGLの手動操作にも範囲の検査を入れた。ZRM 158・PLTCM 227・CGL 226機器。テスト408件（想定外167件）。
- 2026-12-29: V28 隠したラインの位置の計算が毎コマ行われていた不具合（V13から）を直した。熱延の「工程を追う」を、仕上圧延機（F1・ロール・油圧圧下・F7）を主役にした視点と説明に変え、通板を20秒、仕上圧延・巻取りを30秒に延ばした。テスト410件（想定外167件）。
- 2026-12-29: V29 PLTCM・CGLの入側で、板が宙に浮いていた区間へ通板テーブルとサイドガイドを追加。溶接機の入側と出側に、板を下から押し上げてループを作る押上げロールを追加し、「工程を追う」にも場面を足した。テスト415件。 熱延の抽出・脱スケールの視点を、抽出機ではなくスラブそのものを追う形へ変更（`getStock`・カットの `stock` 指定、`N-256`）。
- 2026-12-30: V30 PLTCMの圧延機を1STD〜5STDの表記へ統一。電気学習コース（5ライン各11か所）とシステム構成図（LEVEL 3〜0）を追加。運転室の透過・押せる操作デスク・光変換器とHUB・光ケーブル、現場の機側操作盤とリモートI/O盤、大型モーターの軸受給油装置、純水冷却装置、装入用 PHOTO CELL、板破断の実行（ZRM・PLTCM）、加減速トルクの計算を追加。ZRMの現場の操作盤は撤去。描画プログラムの並列作成と「停止の記録」を追加。ZRM 164・PLTCM 237・CGL 235・製銑・製鋼 214・熱延 216機器。テスト429件（想定外169件）。
