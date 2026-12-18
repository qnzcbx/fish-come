# 04.A · 鱼类资产调查

2026-12-18 从 [Nachat’s Aquarium](https://cda-social.github.io/aquarium/) 的[模型配布页](https://cda-social.github.io/aquarium/models-gallery.html)核对[打包清单](https://cda-social.github.io/aquarium/kit/manifest.json)和[日本淡水缸](https://cda-social.github.io/aquarium/japan-fresh-tank.html)。配布页根据所选条目生成 ZIP。本轮按相同清单直接取得五组原件和共用文件，逐一核对长度和 SHA-256。其余条目仅调查目录。详见[第三方台账](../THIRD_PARTY_ASSETS.md)。

目录共有 212 条。扣除 27 件布景，鱼套件有 178 个鱼类条目、3 个毛绒变体，另有 4 个其他动物。下方沿用配布页标签与默认海水栏，保留观赏品系、性别、幻想变体和原文拼写。标签反映作者的陈列方式，不能据此断定分类学种数、原生分布或放流适宜性。

## 选择与物种核对

- **鲫**使用 `ginbuna` 近缘改造，与手记 *Carassius auratus*、18 cm 对应。[原型资料](https://www.qsr.mlit.go.jp/chikugo/siryo/02-kawa/01_chikugo/gyorui/ginbuna.html)使用 *C. auratus langsdorfii*，原件只标ギンブナ。按[鲫的形态记录](https://fishdb.sinica.edu.tw/taxon/381001-fishdb)处理无须、小口、侧扁而高的体形，保留侧线与长背鳍。原件体侧鳞列和鳃盖清楚，腹下附带一枚多余胸鳍侧影。精修移除侧影，前背增高，腹弧与尾柄增厚，吻端略收，调整尾叉深度和鳍根。优先用于静水草沿。
- **鲤** `magoi`，[Cyprinus carpio](https://nas.er.usgs.gov/queries/factsheet.aspx?SpeciesID=4)。真鲤背长、躯干厚，深金色大鳞和鳍条适合近看，原片嘴边缺独立须体。补两对渐细弯须，口部跟随下颌，缓游惯性加长。适合较深池底。
- **麦穗鱼** `motsugo`，[Pseudorasbora parva](https://swj.beijing.gov.cn/swdt/ztzl/sstxczl/hhjl/202207/P020220705532907481290.pdf#page=12)。尖吻、侧带明显，尾柄细，原图眼圈和侧线完整。保留侧带，缩小鳞面反光尺度，短滑行和高频小幅推进。适合浅水岸边。
- **日本鱊**为项目显示名，保留 `yaritanago` 原名ヤリタナゴ，[Tanakia lanceolata](https://aquarium.co.jp/picturebook/tanakia-lanceolata.html)，另见[物种记录](https://www.nies.go.jp/biodiversity/invasive/DB/detail/50690e.html)。高而扁短，原件粉绿过渡和有色鳍缘辨识度好。抑制饱和度、调整鳞面和鳍膜。作为鳑鲏类缓流对照，暂不列入本池预载。
- **泥鳅** `dojou`，[Misgurnus anguillicaudatus](https://nas.er.usgs.gov/queries/factsheet.aspx?SpeciesID=498)。圆长、尾端钝圆，底色斑点清晰，须和小鳍需要近景处理。补五对口须，去掉大鳞脊高光，改用更短的波长和较大的躯干参与度。适合泥底浅水。

配布清单没有明确标识白条的条目，本轮不把其他细长淡水鱼改名充数。以上资料只用于核对文字和形态。模型、表皮与鳍图均来自所列套件，没有引入外部参考照片。

## 实际取得的原件

五组均有高低两个 GLB、头部与鳃盖 WebP、共同的 Fish Kit 程序和各自的 swim 数据。GLB 含图集，故高低两份加总包含重复图像。下表为文件字节数及套件装配后面数。加工结果和测量方法见[实现报告](04-A.md)。

|标识|高 GLB|低 GLB|头图|鳃盖|装配高 / 低面数|
|---|---:|---:|---:|---:|---:|
|ginbuna|455192|303240|44108|16498|11286 / 1698|
|magoi|452716|302088|34268|12880|9800 / 1419|
|motsugo|431564|282700|29998|9566|9573 / 1465|
|yaritanago|434252|285988|33510|10716|9682 / 1519|
|dojou|400064|255812|16754|5382|8470 / 1362|

## 普通淡水鱼（44）

|资产标识|原名|英文名|
|---|---|---|
|amago|アマゴ|Amago trout|
|koi_showa|錦鯉（昭和三色）|Koi, Showa Sanshoku|
|kamatsuka|カマツカ|Kamatsuka gudgeon|
|shimadojou|シマドジョウ|Striped spined loach|
|oyanirami|オヤニラミ|Japanese aucha perch|
|koi_kohaku|錦鯉（紅白）|Nishikigoi koi, Kohaku|
|nijimasu|ニジマス|Rainbow trout|
|oikawa_male|オイカワ（オス・婚姻色）|Pale Chub (male)|
|oikawa_male2|オイカワ（オス・青緑）|Pale Chub (male, blue-green)|
|oikawa_female|オイカワ（メス）|Pale Chub (female)|
|ayu|鮎|Ayu Sweetfish|
|medaka|メダカ|Himedaka|
|motsugo|モツゴ|Topmouth gudgeon|
|ginbuna|ギンブナ|Silver crucian carp|
|yamame|ヤマメ|Yamame trout|
|blackbass|ブラックバス|Largemouth bass|
|azumanishiki|東錦|Azuma nishiki goldfish|
|shubunkin|朱文金|Shubunkin goldfish|
|herabuna|ヘラブナ|Japanese white crucian carp|
|oranda|オランダシシガシラ|Oranda goldfish|
|bluegill|ブルーギル|Bluegill|
|magoi|コイ（真鯉）|Common carp|
|kamuruchi|カムルチー（ライギョ）|Northern snakehead|
|kawamutsu|カワムツ|Dark chub|
|youkihi|楊貴妃メダカ|Youkihi medaka|
|koi_ogon|錦鯉（黄金）|Koi, Yamabuki Ogon|
|gar|アリゲーターガー|Alligator gar|
|miyuki|幹之（みゆき）メダカ|Miyuki medaka|
|ranchu|ランチュウ|Ranchu goldfish|
|ryukin|琉金|Ryukin goldfish|
|nishikigoi|錦鯉|Nishikigoi Koi (Taisho Sanshoku)|
|dojou|ドジョウ|Oriental weatherfish|
|comet|コメット|Comet goldfish|
|garra|ドクターフィッシュ|Doctor fish (Garra rufa)|
|donko|ドンコ|Donko sleeper|
|wakasagi|ワカサギ|Japanese smelt|
|iwana|イワナ|White-spotted char|
|yoshinobori|ヨシノボリ|Yoshinobori goby|
|wakin|金魚（和金）|Wakin goldfish|
|ugui|ウグイ|Japanese dace|
|baratanago|タイリクバラタナゴ|Rosy bitterling|
|yaritanago|ヤリタナゴ|Yaritanago bitterling|
|unagi|ニホンウナギ|Japanese eel|
|jinmengyo|人面魚|Human-faced carp|

## 热带淡水鱼（36）

|资产标识|原名|英文名|
|---|---|---|
|oscar|オスカー|Oscar|
|cardinal|カージナルテトラ|Cardinal Tetra|
|neontetra|ネオンテトラ|Neon tetra|
|ramynose|ラミーノーズテトラ|Rummy-nose tetra|
|pandacory|コリドラス・パンダ|Panda cory|
|penguintetra|ペンギンテトラ|Penguin tetra|
|abeny|アベニーパファー|Dwarf pufferfish|
|electricyellow|エレクトリックイエロー|Electric yellow cichlid|
|germanram|ジャーマン・ブルー・ラム|German blue ram|
|clownloach|クラウンローチ|Clown loach|
|sterbai|コリドラス・ステルバイ|Sterba's cory|
|sumatra|スマトラ|Tiger barb|
|espei|ラスボラ・エスパエ|Lambchop rasbora|
|zebradanio|ゼブラダニオ|Zebra danio|
|dwarfgourami|ドワーフグラミー|Dwarf gourami|
|piranha|ピラニア・ナッテリー|Red-bellied piranha|
|hatchet|マーブルハチェット|Marbled hatchetfish|
|pearlgourami|パールグラミー|Pearl gourami|
|asianarowana|アジアアロワナ（紅龍）|Asian arowana, super red|
|guppy|グッピー|Fancy guppy|
|neonrainbow|ネオンドワーフレインボー|Neon dwarf rainbowfish|
|discus_turq|ディスカス（レッドターコイズ）|Red Turquoise Discus|
|discus_blue|ディスカス（ブルーダイヤモンド）|Blue Diamond Discus|
|discus_red|ディスカス（レッドメロン）|Red Melon Discus|
|apisto|アピストグラマ・カカトゥオイデス|Cockatoo dwarf cichlid|
|swordtail|ソードテール|Red swordtail|
|silverarowana|シルバーアロワナ|Silver arowana|
|otocinclus|オトシンクルス|Otocinclus catfish|
|cherrybarb|チェリーバルブ|Cherry barb|
|akahire|アカヒレ|White cloud mountain minnow|
|blackmolly|ブラックモーリー|Black molly|
|glowlight|グローライトテトラ|Glowlight tetra|
|platy|プラティ|Southern platyfish|
|congotetra|コンゴテトラ|Congo tetra|
|angelfish|エンゼルフィッシュ|Freshwater angelfish|
|glasscat|グラスキャット|Glass catfish|

## 海水鱼（75）

|资产标识|原名|英文名|
|---|---|---|
|aji|アジ|Horse Mackerel|
|seabass|シーバス|Seabass|
|mebaru|メバル|Rockfish|
|kasago|カサゴ|Scorpionfish|
|saba|サバ|Mackerel|
|tachiuo|タチウオ|Cutlassfish|
|kamasu|カマス|Barracuda|
|sawara|サワラ|Spanish Mackerel|
|buri|ブリ|Yellowtail|
|hiramasa|ヒラマサ|Kingfish|
|magochi|マゴチ|Flathead|
|kihada|キハダ|Yellowfin Tuna|
|kurodai|クロダイ|Black Sea Bream|
|madai|マダイ|Red Sea Bream|
|isaki|イサキ|Chicken Grunt|
|katakuchi|カタクチイワシ|Anchovy|
|onagagure|尾長グレ|Largescale Blackfish|
|isaki_young|イサキ（幼魚）|Grunt (juvenile)|
|kuchibuto|口太グレ|Opaleye|
|shibudai|シブダイ|Star Snapper|
|shiira|シイラ|Common dolphinfish|
|bora|ボラ|Flathead grey mullet|
|tatsunootoshigo|タツノオトシゴ|Crowned seahorse|
|hirame|ヒラメ|Japanese flounder|
|kinmedai|キンメダイ|Splendid alfonsino|
|sanma|サンマ|Pacific saury|
|shimaaji|シマアジ|White trevally|
|nodoguro|ノドグロ|Blackthroat Seaperch|
|mahaze|マハゼ|Yellowfin goby|
|kijihata|キジハタ|Red-spotted grouper|
|itoyori|イトヨリダイ|Golden threadfin bream|
|ikanago|イカナゴ|Japanese sand lance|
|shirozake|シロザケ|Chum salmon|
|sayori|サヨリ|Japanese halfbeak|
|nenbutsu|ネンブツダイ|Half-lined cardinalfish|
|kyusen|キュウセン|Multicolorfin rainbowfish wrasse|
|maiwashi|マイワシ|Japanese Sardine|
|urumeiwashi|ウルメイワシ|Round herring|
|kibinago|キビナゴ|Silver-stripe round herring|
|gonzui|ゴンズイ|Striped eel catfish|
|kagokakidai|カゴカキダイ|Stripey|
|umazurahagi|ウマヅラハギ|Black scraper|
|kuromutsu|クロムツ|Japanese Bluefish|
|ishigakidai|イシガキダイ|Spotted knifejaw|
|ishidai|イシダイ|Barred knifejaw|
|torafugu|トラフグ|Tiger puffer|
|suzumedai|スズメダイ|Pearl-spot chromis|
|nishin|ニシン|Pacific herring|
|kusafugu|クサフグ|Grass puffer|
|amadai|アマダイ|Red tilefish|
|suketoudara|スケトウダラ|Alaska pollock|
|houbou|ホウボウ|Red gurnard|
|kobudai|コブダイ|Asian sheepshead wrasse|
|kuromaguro|クロマグロ|Pacific bluefin tuna|
|shirogisu|シロギス|Japanese whiting|
|kawahagi|カワハギ|Thread-sail filefish|
|kanpachi|カンパチ|Greater amberjack|
|katsuo|カツオ|Skipjack tuna|
|mahata|マハタ|Sevenband grouper|
|shishamo|シシャモ|Shishamo smelt|
|hatahata|ハタハタ|Japanese sandfish|
|konoshiro|コノシロ|Dotted gizzard shad|
|makogarei|マコガレイ|Marbled flounder|
|hokke|ホッケ|Arabesque greenling|
|maanago|マアナゴ|Whitespotted conger|
|ainame|アイナメ|Fat greenling|
|madara|マダラ|Pacific cod|
|managatsuo|マナガツオ|Japanese silver pomfret|
|budai|ブダイ|Japanese parrotfish|
|akahata|アカハタ|Blacktip grouper|
|kue|クエ|Longtooth grouper|
|aigo|アイゴ|Mottled spinefoot|
|shiroguchi|シログチ|White croaker|
|matoudai|マトウダイ|John Dory|
|chibidai|まるマダイ|Round Red Sea Bream|

## 热带海水鱼（23）

|资产标识|原名|英文名|
|---|---|---|
|gamingchinanago|ゲーミングチンアナゴ|Gaming garden eel|
|nishikianago|ニシキアナゴ|Splendid garden eel|
|chinanago|チンアナゴ|Spotted garden eel|
|royalgramma|ロイヤルグラマ|Royal gramma|
|debasuzume|デバスズメダイ|Blue green chromis|
|akanehanagoi|アカネハナゴイ|Peach fairy basslet|
|honsomewake|ホンソメワケベラ|Bluestreak cleaner wrasse|
|somewake|ソメワケヤッコ|Bicolor angelfish|
|napoleon|メガネモチノウオ|Humphead wrasse|
|hatatate|ハタタテハゼ|Fire goby|
|rurisuzume|ルリスズメダイ|Sapphire devil damselfish|
|nanyouhagi|ナンヨウハギ|Palette surgeonfish|
|utsubo|ウツボ|Japanese moray eel|
|tsubameuo|ナンヨウツバメウオ|Longfin batfish|
|harisenbon|ハリセンボン|Long-spine porcupinefish|
|fueyakko|フエヤッコダイ|Forcepsfish|
|kakurekumanomi|カクレクマノミ|Ocellaris clownfish|
|tatejima|タテジマキンチャクダイ|Emperor angelfish|
|kiirohagi|キイロハギ|Yellow tang|
|mandarin|ニシキテグリ|Mandarinfish|
|mongara|モンガラカワハギ|Clown triggerfish|
|togecho|トゲチョウチョウウオ|Threadfin butterflyfish|
|minokasago|ミノカサゴ|Lionfish|

## 其他水生动物（4）

|资产标识|原名|英文名|
|---|---|---|
|aori|アオリイカ|Bigfin reef squid|
|kouika|コウイカ|Golden cuttlefish|
|redbee|レッドビーシュリンプ|Red bee shrimp|
|tenaga|テナガエビ|Long-armed prawn|

## 附录 · 毛绒变体（3）

|资产标识|原名|英文名|
|---|---|---|
|plush_turq|ぬいぐるみのディスカス・赤|Plush discus, red turquoise|
|plush_tetra|ぬいぐるみのカージナルテトラ|Plush cardinal tetra|
|plush_blue|ぬいぐるみのディスカス・青|Plush discus, blue diamond|
