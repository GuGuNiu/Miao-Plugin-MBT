const Country_Spec_List = [
  { code: "CN", zhName: "中国", aliases: ["中国", "中华人民共和国", "china", "prc", "cn"], capital: "北京", capitalEn: "Beijing" },
  { code: "HK", zhName: "香港", aliases: ["香港", "中国香港", "hong kong", "hongkong", "hk"], capital: "香港", capitalEn: "Hong Kong" },
  { code: "MO", zhName: "澳门", aliases: ["澳门", "中国澳门", "macau", "macao", "mo"], capital: "澳门", capitalEn: "Macau" },
  { code: "TW", zhName: "台湾", aliases: ["台湾", "中国台湾", "中國台灣", "臺灣", "台灣", "台湾省", "臺灣省", "台灣省", "taiwan", "tw"], capital: "台北", capitalEn: "Taipei" },
  { code: "KR", zhName: "韩国", aliases: ["韩国", "南韩", "大韩民国", "south korea", "korea", "republic of korea", "kr"], capital: "首尔", capitalEn: "Seoul" },
  { code: "KP", zhName: "朝鲜", aliases: ["朝鲜", "北韩", "north korea", "kp"], capital: "平壤", capitalEn: "Pyongyang" },
  { code: "JP", zhName: "日本", aliases: ["日本", "japan", "jp"], capital: "东京", capitalEn: "Tokyo" },
  { code: "US", zhName: "美国", aliases: ["美国", "美利坚合众国", "united states", "united states of america", "usa", "us"], capital: "华盛顿", capitalEn: "Washington" },
  { code: "CA", zhName: "加拿大", aliases: ["加拿大", "canada", "ca"], capital: "渥太华", capitalEn: "Ottawa" },
  { code: "GB", zhName: "英国", aliases: ["英国", "联合王国", "united kingdom", "great britain", "britain", "england", "uk", "gb"], capital: "伦敦", capitalEn: "London" },
  { code: "AU", zhName: "澳大利亚", aliases: ["澳大利亚", "澳洲", "australia", "au"], capital: "堪培拉", capitalEn: "Canberra" },
  { code: "NZ", zhName: "新西兰", aliases: ["新西兰", "纽西兰", "new zealand", "nz"], capital: "惠灵顿", capitalEn: "Wellington" },
  { code: "FR", zhName: "法国", aliases: ["法国", "france", "fr"], capital: "巴黎", capitalEn: "Paris" },
  { code: "DE", zhName: "德国", aliases: ["德国", "germany", "de"], capital: "柏林", capitalEn: "Berlin" },
  { code: "SG", zhName: "新加坡", aliases: ["新加坡", "狮城", "singapore", "sg"], capital: "新加坡", capitalEn: "Singapore" },
  { code: "TH", zhName: "泰国", aliases: ["泰国", "thailand", "th"], capital: "曼谷", capitalEn: "Bangkok" },
  { code: "MY", zhName: "马来西亚", aliases: ["马来西亚", "大马", "malaysia", "my"], capital: "吉隆坡", capitalEn: "Kuala Lumpur" },
  { code: "VN", zhName: "越南", aliases: ["越南", "vietnam", "viet nam", "vn"], capital: "河内", capitalEn: "Hanoi" },
  { code: "PH", zhName: "菲律宾", aliases: ["菲律宾", "philippines", "ph"], capital: "马尼拉", capitalEn: "Manila" },
  { code: "ID", zhName: "印度尼西亚", aliases: ["印度尼西亚", "印尼", "indonesia", "id"], capital: "雅加达", capitalEn: "Jakarta" },
  { code: "IN", zhName: "印度", aliases: ["印度", "india", "in"], capital: "新德里", capitalEn: "New Delhi" },
  { code: "RU", zhName: "俄罗斯", aliases: ["俄罗斯", "俄国", "russia", "russian federation", "ru"], capital: "莫斯科", capitalEn: "Moscow" },
  { code: "IT", zhName: "意大利", aliases: ["意大利", "italy", "it"], capital: "罗马", capitalEn: "Rome" },
  { code: "ES", zhName: "西班牙", aliases: ["西班牙", "spain", "es"], capital: "马德里", capitalEn: "Madrid" },
  { code: "PT", zhName: "葡萄牙", aliases: ["葡萄牙", "portugal", "pt"], capital: "里斯本", capitalEn: "Lisbon" },
  { code: "NL", zhName: "荷兰", aliases: ["荷兰", "netherlands", "nl"], capital: "阿姆斯特丹", capitalEn: "Amsterdam" },
  { code: "CH", zhName: "瑞士", aliases: ["瑞士", "switzerland", "ch"], capital: "伯尔尼", capitalEn: "Bern" },
  { code: "SE", zhName: "瑞典", aliases: ["瑞典", "sweden", "se"], capital: "斯德哥尔摩", capitalEn: "Stockholm" },
  { code: "NO", zhName: "挪威", aliases: ["挪威", "norway", "no"], capital: "奥斯陆", capitalEn: "Oslo" },
  { code: "FI", zhName: "芬兰", aliases: ["芬兰", "finland", "fi"], capital: "赫尔辛基", capitalEn: "Helsinki" },
  { code: "DK", zhName: "丹麦", aliases: ["丹麦", "denmark", "dk"], capital: "哥本哈根", capitalEn: "Copenhagen" },
  { code: "IE", zhName: "爱尔兰", aliases: ["爱尔兰", "ireland", "ie"], capital: "都柏林", capitalEn: "Dublin" },
  { code: "AE", zhName: "阿联酋", aliases: ["阿联酋", "阿拉伯联合酋长国", "united arab emirates", "uae", "ae"], capital: "阿布扎比", capitalEn: "Abu Dhabi" },
  { code: "SA", zhName: "沙特阿拉伯", aliases: ["沙特阿拉伯", "沙特", "saudi arabia", "sa"], capital: "利雅得", capitalEn: "Riyadh" },
  { code: "TR", zhName: "土耳其", aliases: ["土耳其", "turkey", "türkiye", "turkiye", "tr"], capital: "安卡拉", capitalEn: "Ankara" },
  { code: "BR", zhName: "巴西", aliases: ["巴西", "brazil", "br"], capital: "巴西利亚", capitalEn: "Brasilia" },
  { code: "MX", zhName: "墨西哥", aliases: ["墨西哥", "mexico", "mx"], capital: "墨西哥城", capitalEn: "Mexico City" },
  { code: "AR", zhName: "阿根廷", aliases: ["阿根廷", "argentina", "ar"], capital: "布宜诺斯艾利斯", capitalEn: "Buenos Aires" },
  { code: "ZA", zhName: "南非", aliases: ["南非", "south africa", "za"], capital: "比勒陀利亚", capitalEn: "Pretoria" },
  { code: "EG", zhName: "埃及", aliases: ["埃及", "egypt", "eg"], capital: "开罗", capitalEn: "Cairo" },
  { code: "BN", zhName: "文莱", aliases: ["文莱", "汶莱", "文莱达鲁萨兰国", "brunei", "bn"], capital: "斯里巴加湾", capitalEn: "Bandar Seri Begawan" },
  { code: "KH", zhName: "柬埔寨", aliases: ["柬埔寨", "高棉", "cambodia", "kh"], capital: "金边", capitalEn: "Phnom Penh" },
  { code: "LA", zhName: "老挝", aliases: ["老挝", "寮国", "laos", "la"], capital: "万象", capitalEn: "Vientiane" },
  { code: "MM", zhName: "缅甸", aliases: ["缅甸", "myanmar", "burma", "mm"], capital: "内比都", capitalEn: "Naypyidaw" },
  { code: "NP", zhName: "尼泊尔", aliases: ["尼泊尔", "nepal", "np"], capital: "加德满都", capitalEn: "Kathmandu" },
  { code: "LK", zhName: "斯里兰卡", aliases: ["斯里兰卡", "sri lanka", "lk"], capital: "科伦坡", capitalEn: "Colombo" },
  { code: "BD", zhName: "孟加拉国", aliases: ["孟加拉国", "孟加拉", "bangladesh", "bd"], capital: "达卡", capitalEn: "Dhaka" },
  { code: "PK", zhName: "巴基斯坦", aliases: ["巴基斯坦", "pakistan", "pk"], capital: "伊斯兰堡", capitalEn: "Islamabad" },
  { code: "IR", zhName: "伊朗", aliases: ["伊朗", "iran", "ir"], capital: "德黑兰", capitalEn: "Tehran" },
  { code: "IQ", zhName: "伊拉克", aliases: ["伊拉克", "iraq", "iq"], capital: "巴格达", capitalEn: "Baghdad" },
  { code: "IL", zhName: "以色列", aliases: ["以色列", "israel", "il"], capital: "耶路撒冷", capitalEn: "Jerusalem" },
  { code: "QA", zhName: "卡塔尔", aliases: ["卡塔尔", "qatar", "qa"], capital: "多哈", capitalEn: "Doha" },
  { code: "KW", zhName: "科威特", aliases: ["科威特", "kuwait", "kw"], capital: "科威特城", capitalEn: "Kuwait City" },
  { code: "OM", zhName: "阿曼", aliases: ["阿曼", "oman", "om"], capital: "马斯喀特", capitalEn: "Muscat" },
  { code: "JO", zhName: "约旦", aliases: ["约旦", "jordan", "jo"], capital: "安曼", capitalEn: "Amman" },
  { code: "LB", zhName: "黎巴嫩", aliases: ["黎巴嫩", "lebanon", "lb"], capital: "贝鲁特", capitalEn: "Beirut" },
  { code: "SY", zhName: "叙利亚", aliases: ["叙利亚", "syria", "sy"], capital: "大马士革", capitalEn: "Damascus" },
  { code: "KZ", zhName: "哈萨克斯坦", aliases: ["哈萨克斯坦", "kazakhstan", "kz"], capital: "阿斯塔纳", capitalEn: "Astana" },
  { code: "UZ", zhName: "乌兹别克斯坦", aliases: ["乌兹别克斯坦", "乌兹别克", "uzbekistan", "uz"], capital: "塔什干", capitalEn: "Tashkent" },
  { code: "MN", zhName: "蒙古", aliases: ["蒙古", "蒙古国", "mongolia", "mn"], capital: "乌兰巴托", capitalEn: "Ulan Bator" },
  { code: "UA", zhName: "乌克兰", aliases: ["乌克兰", "ukraine", "ua"], capital: "基辅", capitalEn: "Kyiv" },
  { code: "PL", zhName: "波兰", aliases: ["波兰", "poland", "pl"], capital: "华沙", capitalEn: "Warsaw" },
  { code: "CZ", zhName: "捷克", aliases: ["捷克", "捷克共和国", "czechia", "czech republic", "cz"], capital: "布拉格", capitalEn: "Prague" },
  { code: "HU", zhName: "匈牙利", aliases: ["匈牙利", "hungary", "hu"], capital: "布达佩斯", capitalEn: "Budapest" },
  { code: "AT", zhName: "奥地利", aliases: ["奥地利", "austria", "at"], capital: "维也纳", capitalEn: "Vienna" },
  { code: "BE", zhName: "比利时", aliases: ["比利时", "belgium", "be"], capital: "布鲁塞尔", capitalEn: "Brussels" },
  { code: "GR", zhName: "希腊", aliases: ["希腊", "greece", "gr"], capital: "雅典", capitalEn: "Athens" },
  { code: "CO", zhName: "哥伦比亚", aliases: ["哥伦比亚", "colombia", "co"], capital: "波哥大", capitalEn: "Bogota" },
  { code: "PE", zhName: "秘鲁", aliases: ["秘鲁", "peru", "pe"], capital: "利马", capitalEn: "Lima" },
  { code: "CL", zhName: "智利", aliases: ["智利", "chile", "cl"], capital: "圣地亚哥", capitalEn: "Santiago" },
  { code: "KE", zhName: "肯尼亚", aliases: ["肯尼亚", "kenya", "ke"], capital: "内罗毕", capitalEn: "Nairobi" },
  { code: "NG", zhName: "尼日利亚", aliases: ["尼日利亚", "nigeria", "ng"], capital: "阿布贾", capitalEn: "Abuja" },
  { code: "ET", zhName: "埃塞俄比亚", aliases: ["埃塞俄比亚", "ethiopia", "et"], capital: "亚的斯亚贝巴", capitalEn: "Addis Ababa" },
  { code: "MA", zhName: "摩洛哥", aliases: ["摩洛哥", "morocco", "ma"], capital: "拉巴特", capitalEn: "Rabat" },
  { code: "DZ", zhName: "阿尔及利亚", aliases: ["阿尔及利亚", "algeria", "dz"], capital: "阿尔及尔", capitalEn: "Algiers" },
  { code: "TN", zhName: "突尼斯", aliases: ["突尼斯", "tunisia", "tn"], capital: "突尼斯", capitalEn: "Tunis" }
];

const Country_Extra = [
  ["IS", "冰岛", ["冰岛", "iceland", "is"], "雷克雅未克", "Reykjavik"],
  ["LU", "卢森堡", ["卢森堡", "luxembourg", "lu"], "卢森堡", "Luxembourg"],
  ["MT", "马耳他", ["马耳他", "malta", "mt"], "瓦莱塔", "Valletta"],
  ["CY", "塞浦路斯", ["塞浦路斯", "cyprus", "cy"], "尼科西亚", "Nicosia"],
  ["RO", "罗马尼亚", ["罗马尼亚", "romania", "ro"], "布加勒斯特", "Bucharest"],
  ["BG", "保加利亚", ["保加利亚", "bulgaria", "bg"], "索非亚", "Sofia"],
  ["HR", "克罗地亚", ["克罗地亚", "croatia", "hr"], "萨格勒布", "Zagreb"],
  ["SI", "斯洛文尼亚", ["斯洛文尼亚", "slovenia", "si"], "卢布尔雅那", "Ljubljana"],
  ["SK", "斯洛伐克", ["斯洛伐克", "slovakia", "sk"], "布拉迪斯拉发", "Bratislava"],
  ["RS", "塞尔维亚", ["塞尔维亚", "serbia", "rs"], "贝尔格莱德", "Belgrade"],
  ["BA", "波黑", ["波黑", "波斯尼亚和黑塞哥维那", "bosnia and herzegovina", "bosnia", "ba"], "萨拉热窝", "Sarajevo"],
  ["ME", "黑山", ["黑山", "montenegro", "me"], "波德戈里察", "Podgorica"],
  ["AL", "阿尔巴尼亚", ["阿尔巴尼亚", "albania", "al"], "地拉那", "Tirana"],
  ["MK", "北马其顿", ["北马其顿", "马其顿", "north macedonia", "macedonia", "mk"], "斯科普里", "Skopje"],
  ["BY", "白俄罗斯", ["白俄罗斯", "belarus", "by"], "明斯克", "Minsk"],
  ["MD", "摩尔多瓦", ["摩尔多瓦", "moldova", "md"], "基希讷乌", "Chisinau"],
  ["GE", "格鲁吉亚", ["格鲁吉亚", "georgia", "ge"], "第比利斯", "Tbilisi"],
  ["AM", "亚美尼亚", ["亚美尼亚", "armenia", "am"], "埃里温", "Yerevan"],
  ["AZ", "阿塞拜疆", ["阿塞拜疆", "azerbaijan", "az"], "巴库", "Baku"],
  ["MV", "马尔代夫", ["马尔代夫", "maldives", "mv"], "马累", "Male"],
  ["BT", "不丹", ["不丹", "bhutan", "bt"], "廷布", "Thimphu"],
  ["LI", "列支敦士登", ["列支敦士登", "liechtenstein", "li"], "瓦杜兹", "Vaduz"],
  ["MC", "摩纳哥", ["摩纳哥", "monaco", "mc"], "摩纳哥", "Monaco"],
  ["AD", "安道尔", ["安道尔", "andorra", "ad"], "安道尔城", "Andorra la Vella"],
  ["TZ", "坦桑尼亚", ["坦桑尼亚", "tanzania", "tz"], "多多马", "Dodoma"],
  ["GH", "加纳", ["加纳", "ghana", "gh"], "阿克拉", "Accra"],
  ["SN", "塞内加尔", ["塞内加尔", "senegal", "sn"], "达喀尔", "Dakar"],
  ["CU", "古巴", ["古巴", "cuba", "cu"], "哈瓦那", "Havana"],
  ["JM", "牙买加", ["牙买加", "jamaica", "jm"], "金斯敦", "Kingston"],
  ["BS", "巴哈马", ["巴哈马", "bahamas", "bs"], "拿骚", "Nassau"],
  ["DO", "多米尼加", ["多米尼加", "多米尼加共和国", "dominican republic", "do"], "圣多明各", "Santo Domingo"],
  ["EC", "厄瓜多尔", ["厄瓜多尔", "ecuador", "ec"], "基多", "Quito"],
  ["BO", "玻利维亚", ["玻利维亚", "bolivia", "bo"], "拉巴斯", "La Paz"],
  ["UY", "乌拉圭", ["乌拉圭", "uruguay", "uy"], "蒙得维的亚", "Montevideo"],
  ["PY", "巴拉圭", ["巴拉圭", "paraguay", "py"], "亚松森", "Asuncion"],
  ["VE", "委内瑞拉", ["委内瑞拉", "venezuela", "ve"], "加拉加斯", "Caracas"],
  ["PA", "巴拿马", ["巴拿马", "panama", "pa"], "巴拿马城", "Panama City"],
  ["CR", "哥斯达黎加", ["哥斯达黎加", "costa rica", "cr"], "圣何塞", "San Jose"],
  ["GT", "危地马拉", ["危地马拉", "guatemala", "gt"], "危地马拉城", "Guatemala City"],
  ["FJ", "斐济", ["斐济", "fiji", "fj"], "苏瓦", "Suva"],
  ["MU", "毛里求斯", ["毛里求斯", "毛里裘斯", "mauritius", "mu"], "路易港", "Port Louis"],
  ["MG", "马达加斯加", ["马达加斯加", "madagascar", "mg"], "塔那那利佛", "Antananarivo"],
  ["BH", "巴林", ["巴林", "bahrain", "bh"], "麦纳麦", "Manama"]
];

for (const [code, zhName, aliases, capital, capitalEn] of Country_Extra) {
  Country_Spec_List.push({ code, zhName, aliases, capital, capitalEn });
}

const Country_By_Code_Map = new Map(Country_Spec_List.map((spec) => [spec.code, spec]));
const Country_By_Alias_Map = new Map();
const Country_Prefix_List = [];

for (const spec of Country_Spec_List) {
  for (const alias of spec.aliases) {
    const key = alias.toLowerCase();
    if (!Country_By_Alias_Map.has(key)) Country_By_Alias_Map.set(key, spec);
    if (alias.length >= 2 && !/^[a-z]{2}$/i.test(alias)) {
      Country_Prefix_List.push({ alias, key, spec });
    }
  }
}
Country_Prefix_List.sort((left, right) => right.alias.length - left.alias.length);

export const Cn_Domain_Code_Set = new Set(["CN", "HK", "MO", "TW"]);

const Cn_Province_Seed = [
  { name: "河北", suffixes: ["省"], examples: ["石家庄", "唐山"] },
  { name: "山西", suffixes: ["省"], examples: ["太原", "大同"] },
  { name: "辽宁", suffixes: ["省"], examples: ["沈阳", "大连"] },
  { name: "吉林", suffixes: ["省"], examples: ["长春", "吉林市"] },
  { name: "黑龙江", suffixes: ["省"], examples: ["哈尔滨", "齐齐哈尔"] },
  { name: "江苏", suffixes: ["省"], examples: ["南京", "苏州"] },
  { name: "浙江", suffixes: ["省"], examples: ["杭州", "宁波"] },
  { name: "安徽", suffixes: ["省"], examples: ["合肥", "芜湖"] },
  { name: "福建", suffixes: ["省"], examples: ["福州", "厦门"] },
  { name: "江西", suffixes: ["省"], examples: ["南昌", "赣州"] },
  { name: "山东", suffixes: ["省"], examples: ["济南", "青岛"] },
  { name: "河南", suffixes: ["省"], examples: ["郑州", "洛阳"] },
  { name: "湖北", suffixes: ["省"], examples: ["武汉", "宜昌"] },
  { name: "湖南", suffixes: ["省"], examples: ["长沙", "岳阳"] },
  { name: "广东", suffixes: ["省"], examples: ["广州", "深圳"] },
  { name: "海南", suffixes: ["省"], examples: ["海口", "三亚"] },
  { name: "四川", suffixes: ["省"], examples: ["成都", "绵阳"] },
  { name: "贵州", suffixes: ["省"], examples: ["贵阳", "遵义"] },
  { name: "云南", suffixes: ["省"], examples: ["昆明", "大理"] },
  { name: "陕西", suffixes: ["省"], examples: ["西安", "咸阳"] },
  { name: "甘肃", suffixes: ["省"], examples: ["兰州", "天水"] },
  { name: "青海", suffixes: ["省"], examples: ["西宁", "格尔木"] },
  { name: "台湾", suffixes: ["省"], aliases: ["臺灣", "臺灣省", "台灣", "台灣省", "台湾省"], examples: ["台北", "高雄"], countryCode: "TW" },
  { name: "内蒙古", suffixes: ["自治区"], examples: ["呼和浩特", "包头"] },
  { name: "广西", suffixes: ["自治区", "壮族自治区"], examples: ["南宁", "桂林"] },
  { name: "西藏", suffixes: ["自治区"], examples: ["拉萨", "日喀则"] },
  { name: "宁夏", suffixes: ["自治区", "回族自治区"], examples: ["银川", "中卫"] },
  { name: "新疆", suffixes: ["自治区", "维吾尔自治区"], examples: ["乌鲁木齐", "喀什"] }
];

const Foreign_Region_Seed = [
  { name: "新南威尔士州", kindLabel: "澳大利亚的州级行政区", countryCode: "AU", aliases: ["new south wales", "nsw", "新南威尔士", "新南威尔士州"], examples: ["悉尼", "纽卡斯尔"] },
  { name: "昆士兰州", kindLabel: "澳大利亚的州级行政区", countryCode: "AU", aliases: ["queensland", "qld", "昆士兰", "昆士兰州"], examples: ["布里斯班", "黄金海岸"] },
  { name: "维多利亚州", kindLabel: "澳大利亚的州级行政区", countryCode: "AU", aliases: ["vic", "维多利亚州"], examples: ["墨尔本", "吉朗"] },
  { name: "西澳大利亚州", kindLabel: "澳大利亚的州级行政区", countryCode: "AU", aliases: ["western australia", "wa", "西澳大利亚", "西澳大利亚州", "西澳"], examples: ["珀斯", "弗里曼特尔"] },
  { name: "南澳大利亚州", kindLabel: "澳大利亚的州级行政区", countryCode: "AU", aliases: ["south australia", "南澳大利亚", "南澳大利亚州", "南澳"], examples: ["阿德莱德", "芒特甘比尔"] },
  { name: "塔斯马尼亚州", kindLabel: "澳大利亚的州级行政区", countryCode: "AU", aliases: ["tasmania", "tas", "塔斯马尼亚", "塔斯马尼亚州"], examples: ["霍巴特", "朗塞斯顿"] },
  { name: "北领地", kindLabel: "澳大利亚的领地行政区", countryCode: "AU", aliases: ["northern territory", "nt", "北领地"], examples: ["达尔文", "爱丽丝泉"] },
  { name: "加利福尼亚州", kindLabel: "美国的州级行政区", countryCode: "US", aliases: ["california", "加州", "加利福尼亚", "加利福尼亚州"], examples: ["萨克拉门托", "洛杉矶"] },
  { name: "得克萨斯州", kindLabel: "美国的州级行政区", countryCode: "US", aliases: ["texas", "tx", "得州", "德州", "得克萨斯", "得克萨斯州", "德克萨斯州"], examples: ["奥斯汀", "休斯顿"] },
  { name: "佛罗里达州", kindLabel: "美国的州级行政区", countryCode: "US", aliases: ["florida", "fl", "佛州", "佛罗里达", "佛罗里达州"], examples: ["塔拉哈西", "迈阿密"] },
  { name: "安大略省", kindLabel: "加拿大的省级行政区", countryCode: "CA", aliases: ["ontario", "安大略", "安大略省"], examples: ["多伦多", "渥太华"] },
  { name: "不列颠哥伦比亚省", kindLabel: "加拿大的省级行政区", countryCode: "CA", aliases: ["british columbia", "bc", "不列颠哥伦比亚", "不列颠哥伦比亚省", "卑诗省"], examples: ["维多利亚", "温哥华"] },
  { name: "阿尔伯塔省", kindLabel: "加拿大的省级行政区", countryCode: "CA", aliases: ["alberta", "阿尔伯塔", "阿尔伯塔省"], examples: ["埃德蒙顿", "卡尔加里"] },
  { name: "北海道", kindLabel: "日本的都道府县行政区", countryCode: "JP", aliases: ["hokkaido", "北海道"], examples: ["札幌", "函馆"] },
  { name: "冲绳县", kindLabel: "日本的都道府县行政区", countryCode: "JP", aliases: ["okinawa", "冲绳", "冲绳县"], examples: ["那霸", "石垣"] }
];

const Blocked_Region_Map = new Map();
const Cn_Province_Prefix_List = [];
const Cn_Province_Formal_Name = new Map();

for (const item of Cn_Province_Seed) {
  const entry = {
    name: item.name,
    kindLabel: "省级行政区",
    countryCode: item.countryCode || "CN",
    capital: item.examples[0],
    examples: item.examples
  };
  const formalSuffix = item.suffixes.reduce((longest, suffix) => (suffix.length > longest.length ? suffix : longest), "");
  if (formalSuffix) Cn_Province_Formal_Name.set(item.name, item.name + formalSuffix);
  const keys = [item.name, ...item.suffixes.map((suffix) => item.name + suffix), ...(item.aliases ?? [])];
  for (const key of keys) {
    Blocked_Region_Map.set(key.toLowerCase(), entry);
    Cn_Province_Prefix_List.push({ prefix: key, entry });
  }
}
Cn_Province_Prefix_List.sort((left, right) => right.prefix.length - left.prefix.length);

for (const item of Foreign_Region_Seed) {
  const entry = {
    name: item.name,
    kindLabel: item.kindLabel,
    countryCode: item.countryCode,
    capital: item.examples[0],
    examples: item.examples
  };
  for (const alias of item.aliases) {
    Blocked_Region_Map.set(alias.toLowerCase(), entry);
  }
}

const City_Abbrev_Map = new Map(Object.entries({
  nyc: { displayName: "纽约", placeEn: "New York", countryCode: "US", qualifier: "美国" },
  la: { displayName: "洛杉矶", placeEn: "Los Angeles", countryCode: "US", qualifier: "美国" },
  sf: { displayName: "旧金山", placeEn: "San Francisco", countryCode: "US", qualifier: "美国" },
  dc: { displayName: "华盛顿", placeEn: "Washington", countryCode: "US", qualifier: "美国" },
  chi: { displayName: "芝加哥", placeEn: "Chicago", countryCode: "US", qualifier: "美国" },
  ord: { displayName: "芝加哥", placeEn: "Chicago", countryCode: "US", qualifier: "美国" },
  sea: { displayName: "西雅图", placeEn: "Seattle", countryCode: "US", qualifier: "美国" },
  bos: { displayName: "波士顿", placeEn: "Boston", countryCode: "US", qualifier: "美国" },
  syd: { displayName: "悉尼", placeEn: "Sydney", countryCode: "AU", qualifier: "澳大利亚" },
  mel: { displayName: "墨尔本", placeEn: "Melbourne", countryCode: "AU", qualifier: "澳大利亚" },
  bne: { displayName: "布里斯班", placeEn: "Brisbane", countryCode: "AU", qualifier: "澳大利亚" },
  per: { displayName: "珀斯", placeEn: "Perth", countryCode: "AU", qualifier: "澳大利亚" },
  adl: { displayName: "阿德莱德", placeEn: "Adelaide", countryCode: "AU", qualifier: "澳大利亚" },
  akl: { displayName: "奥克兰", placeEn: "Auckland", countryCode: "NZ", qualifier: "新西兰" },
  ldn: { displayName: "伦敦", placeEn: "London", countryCode: "GB", qualifier: "英国" },
  lon: { displayName: "伦敦", placeEn: "London", countryCode: "GB", qualifier: "英国" },
  par: { displayName: "巴黎", placeEn: "Paris", countryCode: "FR", qualifier: "法国" },
  ber: { displayName: "柏林", placeEn: "Berlin", countryCode: "DE", qualifier: "德国" },
  fra: { displayName: "法兰克福", placeEn: "Frankfurt", countryCode: "DE", qualifier: "德国" },
  muc: { displayName: "慕尼黑", placeEn: "Munich", countryCode: "DE", qualifier: "德国" },
  rom: { displayName: "罗马", placeEn: "Rome", countryCode: "IT", qualifier: "意大利" },
  mil: { displayName: "米兰", placeEn: "Milan", countryCode: "IT", qualifier: "意大利" },
  mad: { displayName: "马德里", placeEn: "Madrid", countryCode: "ES", qualifier: "西班牙" },
  bcn: { displayName: "巴塞罗那", placeEn: "Barcelona", countryCode: "ES", qualifier: "西班牙" },
  ams: { displayName: "阿姆斯特丹", placeEn: "Amsterdam", countryCode: "NL", qualifier: "荷兰" },
  zrh: { displayName: "苏黎世", placeEn: "Zurich", countryCode: "CH", qualifier: "瑞士" },
  tyo: { displayName: "东京", placeEn: "Tokyo", countryCode: "JP", qualifier: "日本" },
  osa: { displayName: "大阪", placeEn: "Osaka", countryCode: "JP", qualifier: "日本" },
  kyo: { displayName: "京都", placeEn: "Kyoto", countryCode: "JP", qualifier: "日本" },
  ngo: { displayName: "名古屋", placeEn: "Nagoya", countryCode: "JP", qualifier: "日本" },
  fuk: { displayName: "福冈", placeEn: "Fukuoka", countryCode: "JP", qualifier: "日本" },
  cts: { displayName: "札幌", placeEn: "Sapporo", countryCode: "JP", qualifier: "日本" },
  sel: { displayName: "首尔", placeEn: "Seoul", countryCode: "KR", qualifier: "韩国" },
  icn: { displayName: "仁川", placeEn: "Incheon", countryCode: "KR", qualifier: "韩国" },
  pus: { displayName: "釜山", placeEn: "Busan", countryCode: "KR", qualifier: "韩国" },
  cju: { displayName: "济州", placeEn: "Jeju", countryCode: "KR", qualifier: "韩国" },
  sin: { displayName: "新加坡", placeEn: "Singapore", countryCode: "SG", qualifier: "新加坡" },
  bkk: { displayName: "曼谷", placeEn: "Bangkok", countryCode: "TH", qualifier: "泰国" },
  kul: { displayName: "吉隆坡", placeEn: "Kuala Lumpur", countryCode: "MY", qualifier: "马来西亚" },
  dxb: { displayName: "迪拜", placeEn: "Dubai", countryCode: "AE", qualifier: "阿联酋" },
  yyz: { displayName: "多伦多", placeEn: "Toronto", countryCode: "CA", qualifier: "加拿大" },
  yvr: { displayName: "温哥华", placeEn: "Vancouver", countryCode: "CA", qualifier: "加拿大" },
  yul: { displayName: "蒙特利尔", placeEn: "Montreal", countryCode: "CA", qualifier: "加拿大" },
  hk: { displayName: "香港", placeEn: "Hong Kong", countryCode: "HK", qualifier: "中国" },
  hkg: { displayName: "香港", placeEn: "Hong Kong", countryCode: "HK", qualifier: "中国" },
  mo: { displayName: "澳门", placeEn: "Macau", countryCode: "MO", qualifier: "中国" },
  mfm: { displayName: "澳门", placeEn: "Macau", countryCode: "MO", qualifier: "中国" },
  tpe: { displayName: "台北", placeEn: "Taipei", countryCode: "TW", qualifier: "台湾" },
  khh: { displayName: "高雄", placeEn: "Kaohsiung", countryCode: "TW", qualifier: "台湾" },
  bj: { displayName: "北京", placeEn: "Beijing", countryCode: "CN", qualifier: "中国" },
  pek: { displayName: "北京", placeEn: "Beijing", countryCode: "CN", qualifier: "中国" },
  sh: { displayName: "上海", placeEn: "Shanghai", countryCode: "CN", qualifier: "中国" },
  sha: { displayName: "上海", placeEn: "Shanghai", countryCode: "CN", qualifier: "中国" },
  gz: { displayName: "广州", placeEn: "Guangzhou", countryCode: "CN", qualifier: "中国" },
  can: { displayName: "广州", placeEn: "Guangzhou", countryCode: "CN", qualifier: "中国" },
  sz: { displayName: "深圳", placeEn: "Shenzhen", countryCode: "CN", qualifier: "中国" },
  szx: { displayName: "深圳", placeEn: "Shenzhen", countryCode: "CN", qualifier: "中国" },
  cd: { displayName: "成都", placeEn: "Chengdu", countryCode: "CN", qualifier: "中国" },
  ctu: { displayName: "成都", placeEn: "Chengdu", countryCode: "CN", qualifier: "中国" },
  hz: { displayName: "杭州", placeEn: "Hangzhou", countryCode: "CN", qualifier: "中国" },
  hgh: { displayName: "杭州", placeEn: "Hangzhou", countryCode: "CN", qualifier: "中国" },
  nj: { displayName: "南京", placeEn: "Nanjing", countryCode: "CN", qualifier: "中国" },
  nkg: { displayName: "南京", placeEn: "Nanjing", countryCode: "CN", qualifier: "中国" },
  wh: { displayName: "武汉", placeEn: "Wuhan", countryCode: "CN", qualifier: "中国" },
  wuh: { displayName: "武汉", placeEn: "Wuhan", countryCode: "CN", qualifier: "中国" },
  xa: { displayName: "西安", placeEn: "Xi'an", countryCode: "CN", qualifier: "中国" },
  xiy: { displayName: "西安", placeEn: "Xi'an", countryCode: "CN", qualifier: "中国" },
  cq: { displayName: "重庆", placeEn: "Chongqing", countryCode: "CN", qualifier: "中国" },
  ckg: { displayName: "重庆", placeEn: "Chongqing", countryCode: "CN", qualifier: "中国" },
  tj: { displayName: "天津", placeEn: "Tianjin", countryCode: "CN", qualifier: "中国" },
  tsn: { displayName: "天津", placeEn: "Tianjin", countryCode: "CN", qualifier: "中国" },
  cs: { displayName: "长沙", placeEn: "Changsha", countryCode: "CN", qualifier: "中国" },
  csx: { displayName: "长沙", placeEn: "Changsha", countryCode: "CN", qualifier: "中国" },
  xm: { displayName: "厦门", placeEn: "Xiamen", countryCode: "CN", qualifier: "中国" },
  xmn: { displayName: "厦门", placeEn: "Xiamen", countryCode: "CN", qualifier: "中国" },
  fz: { displayName: "福州", placeEn: "Fuzhou", countryCode: "CN", qualifier: "中国" },
  foc: { displayName: "福州", placeEn: "Fuzhou", countryCode: "CN", qualifier: "中国" }
}));

const Cn_City_En_Seed = [
  ["北京", "Beijing"], ["上海", "Shanghai"], ["广州", "Guangzhou"], ["深圳", "Shenzhen"],
  ["成都", "Chengdu"], ["杭州", "Hangzhou"], ["西安", "Xi'an"], ["重庆", "Chongqing"],
  ["武汉", "Wuhan"], ["南京", "Nanjing"], ["哈尔滨", "Harbin"], ["乌鲁木齐", "Urumqi"],
  ["拉萨", "Lhasa"], ["三亚", "Sanya"], ["厦门", "Xiamen"], ["朝阳", "Chaoyang"],
  ["吉林", "Jilin"], ["青岛", "Qingdao"], ["大连", "Dalian"], ["苏州", "Suzhou"], ["昆明", "Kunming"]
];
const Cn_City_En_Map = new Map(Cn_City_En_Seed);

function Resolve_Cn_City_En(text = "") {
  const key = String(text ?? "").trim();
  if (!key) return "";
  return Cn_City_En_Map.get(key) || Cn_City_En_Map.get(Strip_Cn_Admin_Tail(key)) || "";
}

const Overseas_Exonym_Map = new Map(Object.entries({
  仁川: { displayName: "仁川", placeEn: "Incheon", countryCode: "KR" },
  仁川广域市: { displayName: "仁川", placeEn: "Incheon", countryCode: "KR" },
  首尔: { displayName: "首尔", placeEn: "Seoul", countryCode: "KR" },
  首尔特别市: { displayName: "首尔", placeEn: "Seoul", countryCode: "KR" },
  汉城: { displayName: "首尔", placeEn: "Seoul", countryCode: "KR" },
  釜山: { displayName: "釜山", placeEn: "Busan", countryCode: "KR" },
  釜山广域市: { displayName: "釜山", placeEn: "Busan", countryCode: "KR" },
  济州: { displayName: "济州", placeEn: "Jeju", countryCode: "KR" },
  济州市: { displayName: "济州", placeEn: "Jeju", countryCode: "KR" },
  大邱: { displayName: "大邱", placeEn: "Daegu", countryCode: "KR" },
  大田: { displayName: "大田", placeEn: "Daejeon", countryCode: "KR" },
  光州: { displayName: "光州", placeEn: "Gwangju", countryCode: "KR" },
  水原: { displayName: "水原", placeEn: "Suwon", countryCode: "KR" },
  蔚山: { displayName: "蔚山", placeEn: "Ulsan", countryCode: "KR" },
  春川: { displayName: "春川", placeEn: "Chuncheon", countryCode: "KR" },
  庆州: { displayName: "庆州", placeEn: "Gyeongju", countryCode: "KR" },
  清州: { displayName: "清州", placeEn: "Cheongju", countryCode: "KR" },
  江陵: { displayName: "江陵", placeEn: "Gangneung", countryCode: "KR" },
  横滨: { displayName: "横滨", placeEn: "Yokohama", countryCode: "JP" },
  神户: { displayName: "神户", placeEn: "Kobe", countryCode: "JP" },
  仙台: { displayName: "仙台", placeEn: "Sendai", countryCode: "JP" },
  广岛: { displayName: "广岛", placeEn: "Hiroshima", countryCode: "JP" },
  长崎: { displayName: "长崎", placeEn: "Nagasaki", countryCode: "JP" },
  那霸: { displayName: "那霸", placeEn: "Naha", countryCode: "JP" },
  普吉: { displayName: "普吉", placeEn: "Phuket", countryCode: "TH" },
  普吉岛: { displayName: "普吉", placeEn: "Phuket", countryCode: "TH" },
  清迈: { displayName: "清迈", placeEn: "Chiang Mai", countryCode: "TH" },
  芭提雅: { displayName: "芭提雅", placeEn: "Pattaya", countryCode: "TH" },
  槟城: { displayName: "槟城", placeEn: "George Town", countryCode: "MY" },
  新山: { displayName: "新山", placeEn: "Johor Bahru", countryCode: "MY" },
  胡志明: { displayName: "胡志明市", placeEn: "Ho Chi Minh City", countryCode: "VN" },
  胡志明市: { displayName: "胡志明市", placeEn: "Ho Chi Minh City", countryCode: "VN" },
  河内: { displayName: "河内", placeEn: "Hanoi", countryCode: "VN" },
  岘港: { displayName: "岘港", placeEn: "Da Nang", countryCode: "VN" },
  芽庄: { displayName: "芽庄", placeEn: "Nha Trang", countryCode: "VN" },
  巴厘岛: { displayName: "巴厘岛", placeEn: "Denpasar", countryCode: "ID" }
}));

const City_Seed = [
  { name: "马尼拉", placeEn: "Manila", countryCode: "PH" },
  { name: "宿务", placeEn: "Cebu City", countryCode: "PH" },
  { name: "宿务市", displayName: "宿务", placeEn: "Cebu City", countryCode: "PH" },
  { name: "达沃", placeEn: "Davao", countryCode: "PH" },
  { name: "雅加达", placeEn: "Jakarta", countryCode: "ID" },
  { name: "泗水", placeEn: "Surabaya", countryCode: "ID" },
  { name: "万隆", placeEn: "Bandung", countryCode: "ID" },
  { name: "日惹", placeEn: "Yogyakarta", countryCode: "ID" },
  { name: "登巴萨", placeEn: "Denpasar", countryCode: "ID" },
  { name: "吉隆坡", placeEn: "Kuala Lumpur", countryCode: "MY" },
  { name: "古晋", placeEn: "Kuching", countryCode: "MY" },
  { name: "亚庇", placeEn: "Kota Kinabalu", countryCode: "MY" },
  { name: "曼谷", placeEn: "Bangkok", countryCode: "TH" },
  { name: "合艾", placeEn: "Hat Yai", countryCode: "TH" },
  { name: "金边", placeEn: "Phnom Penh", countryCode: "KH" },
  { name: "暹粒", placeEn: "Siem Reap", countryCode: "KH" },
  { name: "万象", placeEn: "Vientiane", countryCode: "LA" },
  { name: "琅勃拉邦", placeEn: "Luang Prabang", countryCode: "LA" },
  { name: "仰光", placeEn: "Yangon", countryCode: "MM" },
  { name: "内比都", placeEn: "Naypyidaw", countryCode: "MM" },
  { name: "曼德勒", placeEn: "Mandalay", countryCode: "MM" },
  { name: "科伦坡", placeEn: "Colombo", countryCode: "LK" },
  { name: "加德满都", placeEn: "Kathmandu", countryCode: "NP" },
  { name: "达卡", placeEn: "Dhaka", countryCode: "BD" },
  { name: "孟买", placeEn: "Mumbai", countryCode: "IN" },
  { name: "新德里", placeEn: "New Delhi", countryCode: "IN" },
  { name: "德里", placeEn: "Delhi", countryCode: "IN" },
  { name: "班加罗尔", placeEn: "Bengaluru", countryCode: "IN" },
  { name: "加尔各答", placeEn: "Kolkata", countryCode: "IN" },
  { name: "金奈", placeEn: "Chennai", countryCode: "IN" },
  { name: "卡拉奇", placeEn: "Karachi", countryCode: "PK" },
  { name: "拉合尔", placeEn: "Lahore", countryCode: "PK" },
  { name: "伊斯兰堡", placeEn: "Islamabad", countryCode: "PK" },
  { name: "开罗", placeEn: "Cairo", countryCode: "EG" },
  { name: "亚历山大港", placeEn: "Alexandria", countryCode: "EG" },
  { name: "德黑兰", placeEn: "Tehran", countryCode: "IR" },
  { name: "迪拜", placeEn: "Dubai", countryCode: "AE" },
  { name: "阿布扎比", placeEn: "Abu Dhabi", countryCode: "AE" },
  { name: "多哈", placeEn: "Doha", countryCode: "QA" },
  { name: "利雅得", placeEn: "Riyadh", countryCode: "SA" },
  { name: "吉达", placeEn: "Jeddah", countryCode: "SA" },
  { name: "特拉维夫", placeEn: "Tel Aviv", countryCode: "IL" },
  { name: "耶路撒冷", placeEn: "Jerusalem", countryCode: "IL" },
  { name: "伊斯坦布尔", placeEn: "Istanbul", countryCode: "TR" },
  { name: "安卡拉", placeEn: "Ankara", countryCode: "TR" },
  { name: "巴格达", placeEn: "Baghdad", countryCode: "IQ" },
  { name: "莫斯科", placeEn: "Moscow", countryCode: "RU" },
  { name: "圣彼得堡", placeEn: "Saint Petersburg", countryCode: "RU" },
  { name: "基辅", placeEn: "Kyiv", countryCode: "UA" },
  { name: "华沙", placeEn: "Warsaw", countryCode: "PL" },
  { name: "布拉格", placeEn: "Prague", countryCode: "CZ" },
  { name: "布达佩斯", placeEn: "Budapest", countryCode: "HU" },
  { name: "维也纳", placeEn: "Vienna", countryCode: "AT" },
  { name: "柏林", placeEn: "Berlin", countryCode: "DE" },
  { name: "慕尼黑", placeEn: "Munich", countryCode: "DE" },
  { name: "汉堡", placeEn: "Hamburg", countryCode: "DE" },
  { name: "法兰克福", placeEn: "Frankfurt", countryCode: "DE" },
  { name: "巴黎", placeEn: "Paris", countryCode: "FR" },
  { name: "马赛", placeEn: "Marseille", countryCode: "FR" },
  { name: "里昂", placeEn: "Lyon", countryCode: "FR" },
  { name: "伦敦", placeEn: "London", countryCode: "GB" },
  { name: "曼彻斯特", placeEn: "Manchester", countryCode: "GB" },
  { name: "爱丁堡", placeEn: "Edinburgh", countryCode: "GB" },
  { name: "都柏林", placeEn: "Dublin", countryCode: "IE" },
  { name: "阿姆斯特丹", placeEn: "Amsterdam", countryCode: "NL" },
  { name: "布鲁塞尔", placeEn: "Brussels", countryCode: "BE" },
  { name: "苏黎世", placeEn: "Zurich", countryCode: "CH" },
  { name: "日内瓦", placeEn: "Geneva", countryCode: "CH" },
  { name: "马德里", placeEn: "Madrid", countryCode: "ES" },
  { name: "巴塞罗那", placeEn: "Barcelona", countryCode: "ES" },
  { name: "里斯本", placeEn: "Lisbon", countryCode: "PT" },
  { name: "罗马", placeEn: "Rome", countryCode: "IT" },
  { name: "米兰", placeEn: "Milan", countryCode: "IT" },
  { name: "威尼斯", placeEn: "Venice", countryCode: "IT" },
  { name: "雅典", placeEn: "Athens", countryCode: "GR" },
  { name: "斯德哥尔摩", placeEn: "Stockholm", countryCode: "SE" },
  { name: "奥斯陆", placeEn: "Oslo", countryCode: "NO" },
  { name: "哥本哈根", placeEn: "Copenhagen", countryCode: "DK" },
  { name: "赫尔辛基", placeEn: "Helsinki", countryCode: "FI" },
  { name: "东京", placeEn: "Tokyo", countryCode: "JP" },
  { name: "东京都", displayName: "东京", placeEn: "Tokyo", countryCode: "JP" },
  { name: "大阪", placeEn: "Osaka", countryCode: "JP" },
  { name: "大阪府", displayName: "大阪", placeEn: "Osaka", countryCode: "JP" },
  { name: "京都", placeEn: "Kyoto", countryCode: "JP" },
  { name: "名古屋", placeEn: "Nagoya", countryCode: "JP" },
  { name: "福冈", placeEn: "Fukuoka", countryCode: "JP" },
  { name: "札幌", placeEn: "Sapporo", countryCode: "JP" },
  { name: "冲绳", displayName: "那霸", placeEn: "Naha", countryCode: "JP" },
  { name: "纽约", placeEn: "New York", countryCode: "US" },
  { name: "华盛顿", placeEn: "Washington", countryCode: "US" },
  { name: "波士顿", placeEn: "Boston", countryCode: "US" },
  { name: "芝加哥", placeEn: "Chicago", countryCode: "US" },
  { name: "西雅图", placeEn: "Seattle", countryCode: "US" },
  { name: "洛杉矶", placeEn: "Los Angeles", countryCode: "US" },
  { name: "旧金山", placeEn: "San Francisco", countryCode: "US" },
  { name: "拉斯维加斯", placeEn: "Las Vegas", countryCode: "US" },
  { name: "迈阿密", placeEn: "Miami", countryCode: "US" },
  { name: "休斯顿", placeEn: "Houston", countryCode: "US" },
  { name: "达拉斯", placeEn: "Dallas", countryCode: "US" },
  { name: "丹佛", placeEn: "Denver", countryCode: "US" },
  { name: "亚特兰大", placeEn: "Atlanta", countryCode: "US" },
  { name: "费城", placeEn: "Philadelphia", countryCode: "US" },
  { name: "底特律", placeEn: "Detroit", countryCode: "US" },
  { name: "檀香山", placeEn: "Honolulu", countryCode: "US" },
  { name: "温哥华", placeEn: "Vancouver", countryCode: "CA" },
  { name: "多伦多", placeEn: "Toronto", countryCode: "CA" },
  { name: "渥太华", placeEn: "Ottawa", countryCode: "CA" },
  { name: "蒙特利尔", placeEn: "Montreal", countryCode: "CA" },
  { name: "卡尔加里", placeEn: "Calgary", countryCode: "CA" },
  { name: "埃德蒙顿", placeEn: "Edmonton", countryCode: "CA" },
  { name: "悉尼", placeEn: "Sydney", countryCode: "AU" },
  { name: "墨尔本", placeEn: "Melbourne", countryCode: "AU" },
  { name: "布里斯班", placeEn: "Brisbane", countryCode: "AU" },
  { name: "珀斯", placeEn: "Perth", countryCode: "AU" },
  { name: "阿德莱德", placeEn: "Adelaide", countryCode: "AU" },
  { name: "奥克兰", placeEn: "Auckland", countryCode: "NZ" },
  { name: "惠灵顿", placeEn: "Wellington", countryCode: "NZ" },
  { name: "墨西哥城", placeEn: "Mexico City", countryCode: "MX" },
  { name: "圣保罗", placeEn: "Sao Paulo", countryCode: "BR" },
  { name: "里约热内卢", placeEn: "Rio de Janeiro", countryCode: "BR" },
  { name: "布宜诺斯艾利斯", placeEn: "Buenos Aires", countryCode: "AR" },
  { name: "圣地亚哥", placeEn: "Santiago", countryCode: "CL" },
  { name: "利马", placeEn: "Lima", countryCode: "PE" },
  { name: "波哥大", placeEn: "Bogota", countryCode: "CO" },
  { name: "内罗毕", placeEn: "Nairobi", countryCode: "KE" },
  { name: "约翰内斯堡", placeEn: "Johannesburg", countryCode: "ZA" },
  { name: "开普敦", placeEn: "Cape Town", countryCode: "ZA" },
  { name: "比勒陀利亚", placeEn: "Pretoria", countryCode: "ZA" },
  { name: "台北", placeEn: "Taipei", countryCode: "TW" },
  { name: "新北", placeEn: "New Taipei", countryCode: "TW" },
  { name: "台中", placeEn: "Taichung", countryCode: "TW" },
  { name: "台南", placeEn: "Tainan", countryCode: "TW" },
  { name: "高雄", placeEn: "Kaohsiung", countryCode: "TW" },
  { name: "基隆", placeEn: "Keelung", countryCode: "TW" },
  { name: "新竹", placeEn: "Hsinchu", countryCode: "TW" },
  { name: "嘉义", placeEn: "Chiayi", countryCode: "TW" },
  { name: "桃园", placeEn: "Taoyuan", countryCode: "TW" },
  { name: "花莲", placeEn: "Hualien", countryCode: "TW" },
  { name: "金门", placeEn: "Jincheng", countryCode: "TW" },
  { name: "金门县", displayName: "金门", placeEn: "Jincheng", countryCode: "TW" },
  { name: "金門縣", displayName: "金门", placeEn: "Jincheng", countryCode: "TW" },
  { name: "马祖", placeEn: "Nangan", countryCode: "TW" },
  { name: "大叻", placeEn: "Da Lat", countryCode: "VN" },
  { name: "顺化", placeEn: "Hue", countryCode: "VN" },
  { name: "芹苴", placeEn: "Can Tho", countryCode: "VN" },
  { name: "海防", placeEn: "Haiphong", countryCode: "VN" },
  { name: "平壤", placeEn: "Pyongyang", countryCode: "KP" },
  { name: "堪培拉", placeEn: "Canberra", countryCode: "AU" },
  { name: "巴西利亚", placeEn: "Brasilia", countryCode: "BR" },
  { name: "伯尔尼", placeEn: "Bern", countryCode: "CH" },
  { name: "阿斯塔纳", placeEn: "Astana", countryCode: "KZ" },
  { name: "塔什干", placeEn: "Tashkent", countryCode: "UZ" },
  { name: "乌兰巴托", placeEn: "Ulan Bator", countryCode: "MN" },
  { name: "阿布贾", placeEn: "Abuja", countryCode: "NG" },
  { name: "亚的斯亚贝巴", placeEn: "Addis Ababa", countryCode: "ET" },
  { name: "拉巴特", placeEn: "Rabat", countryCode: "MA" },
  { name: "阿尔及尔", placeEn: "Algiers", countryCode: "DZ" },
  { name: "突尼斯", placeEn: "Tunis", countryCode: "TN" },
  { name: "马斯喀特", placeEn: "Muscat", countryCode: "OM" },
  { name: "安曼", placeEn: "Amman", countryCode: "JO" },
  { name: "贝鲁特", placeEn: "Beirut", countryCode: "LB" },
  { name: "大马士革", placeEn: "Damascus", countryCode: "SY" },
  { name: "科威特城", placeEn: "Kuwait City", countryCode: "KW" }
];

for (const item of City_Seed) {
  if (Overseas_Exonym_Map.has(item.name)) continue;
  Overseas_Exonym_Map.set(item.name, {
    displayName: item.displayName || item.name,
    placeEn: item.placeEn,
    countryCode: item.countryCode
  });
}

const City_Extra = [
  ["熊本", "Kumamoto", "JP"],
  ["鹿儿岛", "Kagoshima", "JP"],
  ["金泽", "Kanazawa", "JP"],
  ["奈良", "Nara", "JP"],
  ["函馆", "Hakodate", "JP"],
  ["小樽", "Otaru", "JP"],
  ["旭川", "Asahikawa", "JP"],
  ["箱根", "Hakone", "JP"],
  ["镰仓", "Kamakura", "JP"],
  ["轻井泽", "Karuizawa", "JP"],
  ["静冈", "Shizuoka", "JP"],
  ["滨松", "Hamamatsu", "JP"],
  ["千叶", "Chiba", "JP"],
  ["埼玉", "Saitama", "JP"],
  ["川崎", "Kawasaki", "JP"],
  ["北九州", "Kitakyushu", "JP"],
  ["姬路", "Himeji", "JP"],
  ["冈山", "Okayama", "JP"],
  ["松山", "Matsuyama", "JP"],
  ["高松", "Takamatsu", "JP"],
  ["高知", "Kochi", "JP"],
  ["长野", "Nagano", "JP"],
  ["新潟", "Niigata", "JP"],
  ["富山", "Toyama", "JP"],
  ["福岛", "Fukushima", "JP"],
  ["宇都宫", "Utsunomiya", "JP"],
  ["松本", "Matsumoto", "JP"],
  ["别府", "Beppu", "JP"],
  ["大分", "Oita", "JP"],
  ["佐世保", "Sasebo", "JP"],
  ["宫崎", "Miyazaki", "JP"],
  ["石垣", "Ishigaki", "JP"],
  ["宫古岛", "Miyakojima", "JP"],
  ["全州", "Jeonju", "KR"],
  ["丽水", "Yeosu", "KR"],
  ["浦项", "Pohang", "KR"],
  ["昌原", "Changwon", "KR"],
  ["束草", "Sokcho", "KR"],
  ["世宗", "Sejong", "KR"],
  ["安山", "Ansan", "KR"],
  ["城南", "Seongnam", "KR"],
  ["高阳", "Goyang", "KR"],
  ["原州", "Wonju", "KR"],
  ["天安", "Cheonan", "KR"],
  ["木浦", "Mokpo", "KR"],
  ["安东", "Andong", "KR"],
  ["巨济", "Geoje", "KR"],
  ["金浦", "Gimpo", "KR"],
  ["平泽", "Pyeongtaek", "KR"],
  ["龙仁", "Yongin", "KR"],
  ["富川", "Bucheon", "KR"],
  ["安养", "Anyang", "KR"],
  ["议政府", "Uijeongbu", "KR"],
  ["济州岛", "Jeju City", "KR", "济州"],
  ["宜兰", "Yilan", "TW"],
  ["屏东", "Pingtung", "TW"],
  ["台东", "Taitung", "TW"],
  ["南投", "Nantou", "TW"],
  ["彰化", "Changhua", "TW"],
  ["苗栗", "Miaoli", "TW"],
  ["澎湖", "Penghu", "TW"],
  ["垦丁", "Hengchun", "TW", "垦丁"],
  ["淡水", "Danshui", "TW"],
  ["九份", "Jiufen", "TW"],
  ["恒春", "Hengchun", "TW"],
  ["甲米", "Krabi", "TH"],
  ["清莱", "Chiang Rai", "TH"],
  ["华欣", "Hua Hin", "TH"],
  ["大城", "Phra Nakhon Si Ayutthaya", "TH", "大城"],
  ["素可泰", "Sukhothai", "TH"],
  ["苏梅岛", "Ko Samui", "TH", "苏梅岛"],
  ["拜县", "Pai", "TH"],
  ["北碧", "Kanchanaburi", "TH"],
  ["乌隆", "Udon Thani", "TH"],
  ["孔敬", "Khon Kaen", "TH"],
  ["呵叻", "Nakhon Ratchasima", "TH"],
  ["攀牙", "Phang Nga", "TH"],
  ["董里", "Trang", "TH"],
  ["宋卡", "Songkhla", "TH"],
  ["象岛", "Ko Chang", "TH"],
  ["会安", "Hoi An", "VN"],
  ["下龙", "Ha Long", "VN"],
  ["富国岛", "Phu Quoc", "VN"],
  ["美奈", "Mui Ne", "VN"],
  ["宁平", "Ninh Binh", "VN"],
  ["归仁", "Qui Nhon", "VN"],
  ["头顿", "Vung Tau", "VN"],
  ["潘切", "Phan Thiet", "VN"],
  ["金兰", "Cam Ranh", "VN"],
  ["邦美蜀", "Buon Ma Thuot", "VN"],
  ["马六甲", "Malacca", "MY"],
  ["兰卡威", "Langkawi", "MY"],
  ["怡保", "Ipoh", "MY"],
  ["云顶", "Genting Highlands", "MY"],
  ["仙本那", "Semporna", "MY"],
  ["关丹", "Kuantan", "MY"],
  ["芙蓉", "Seremban", "MY"],
  ["热浪岛", "Redang", "MY"],
  ["棉兰", "Medan", "ID"],
  ["三宝垄", "Semarang", "ID"],
  ["望加锡", "Makassar", "ID"],
  ["巨港", "Palembang", "ID"],
  ["龙目岛", "Mataram", "ID", "龙目岛"],
  ["美娜多", "Manado", "ID"],
  ["巴淡岛", "Batam", "ID"],
  ["民丹岛", "Tanjung Pinang", "ID", "民丹岛"],
  ["梭罗", "Surakarta", "ID"],
  ["长滩岛", "Malay", "PH", "长滩岛"],
  ["碧瑶", "Baguio", "PH"],
  ["巴拉望", "Puerto Princesa", "PH"],
  ["爱妮岛", "El Nido", "PH"],
  ["克拉克", "Angeles", "PH", "克拉克"],
  ["伊洛伊洛", "Iloilo", "PH"],
  ["薄荷岛", "Tagbilaran", "PH", "薄荷岛"],
  ["蒲甘", "Bagan", "MM"],
  ["西哈努克", "Sihanoukville", "KH"],
  ["马德望", "Battambang", "KH"],
  ["贡布", "Kampot", "KH"],
  ["巴色", "Pakse", "LA"],
  ["万荣", "Vang Vieng", "LA"],
  ["海得拉巴", "Hyderabad", "IN"],
  ["浦那", "Pune", "IN"],
  ["艾哈迈达巴德", "Ahmedabad", "IN"],
  ["斋浦尔", "Jaipur", "IN"],
  ["阿格拉", "Agra", "IN"],
  ["瓦拉纳西", "Varanasi", "IN"],
  ["果阿", "Panaji", "IN", "果阿"],
  ["柯钦", "Kochi", "IN"],
  ["昌迪加尔", "Chandigarh", "IN"],
  ["勒克瑙", "Lucknow", "IN"],
  ["乌代布尔", "Udaipur", "IN"],
  ["阿姆利则", "Amritsar", "IN"],
  ["迈索尔", "Mysuru", "IN"],
  ["白沙瓦", "Peshawar", "PK"],
  ["木尔坦", "Multan", "PK"],
  ["吉大港", "Chattogram", "BD"],
  ["博卡拉", "Pokhara", "NP"],
  ["蓝毗尼", "Lumbini", "NP"],
  ["康提", "Kandy", "LK"],
  ["加勒", "Galle", "LK"],
  ["尼甘布", "Negombo", "LK"],
  ["马累", "Male", "MV"],
  ["廷布", "Thimphu", "BT"],
  ["帕罗", "Paro", "BT"],
  ["沙迦", "Sharjah", "AE"],
  ["麦加", "Makkah", "SA"],
  ["麦地那", "Medina", "SA"],
  ["达曼", "Dammam", "SA"],
  ["安塔利亚", "Antalya", "TR"],
  ["伊兹密尔", "Izmir", "TR"],
  ["博德鲁姆", "Bodrum", "TR"],
  ["费特希耶", "Fethiye", "TR"],
  ["格雷梅", "Goreme", "TR"],
  ["特拉布宗", "Trabzon", "TR"],
  ["代尼兹利", "Denizli", "TR"],
  ["海法", "Haifa", "IL"],
  ["埃拉特", "Eilat", "IL"],
  ["亚喀巴", "Aqaba", "JO"],
  ["佩特拉", "Wadi Musa", "JO"],
  ["卢克索", "Luxor", "EG"],
  ["阿斯旺", "Aswan", "EG"],
  ["沙姆沙伊赫", "Sharm El Sheikh", "EG"],
  ["赫尔格达", "Hurghada", "EG"],
  ["卡萨布兰卡", "Casablanca", "MA"],
  ["马拉喀什", "Marrakesh", "MA"],
  ["非斯", "Fes", "MA"],
  ["丹吉尔", "Tangier", "MA"],
  ["舍夫沙万", "Chefchaouen", "MA"],
  ["阿加迪尔", "Agadir", "MA"],
  ["蒙巴萨", "Mombasa", "KE"],
  ["达累斯萨拉姆", "Dar es Salaam", "TZ"],
  ["阿鲁沙", "Arusha", "TZ"],
  ["桑给巴尔", "Zanzibar", "TZ"],
  ["多多马", "Dodoma", "TZ"],
  ["德班", "Durban", "ZA"],
  ["拉各斯", "Lagos", "NG"],
  ["阿克拉", "Accra", "GH"],
  ["达喀尔", "Dakar", "SN"],
  ["路易港", "Port Louis", "MU"],
  ["塔那那利佛", "Antananarivo", "MG"],
  ["伯明翰", "Birmingham", "GB"],
  ["格拉斯哥", "Glasgow", "GB"],
  ["利物浦", "Liverpool", "GB"],
  ["剑桥", "Cambridge", "GB"],
  ["牛津", "Oxford", "GB"],
  ["布里斯托", "Bristol", "GB"],
  ["利兹", "Leeds", "GB"],
  ["谢菲尔德", "Sheffield", "GB"],
  ["诺丁汉", "Nottingham", "GB"],
  ["南安普顿", "Southampton", "GB"],
  ["约克", "York", "GB"],
  ["巴斯", "Bath", "GB"],
  ["考文垂", "Coventry", "GB"],
  ["卡迪夫", "Cardiff", "GB"],
  ["贝尔法斯特", "Belfast", "GB"],
  ["布莱顿", "Brighton", "GB"],
  ["朴茨茅斯", "Portsmouth", "GB"],
  ["阿伯丁", "Aberdeen", "GB"],
  ["埃克塞特", "Exeter", "GB"],
  ["杜伦", "Durham", "GB"],
  ["兰卡斯特", "Lancaster", "GB"],
  ["斯旺西", "Swansea", "GB"],
  ["普利茅斯", "Plymouth", "GB"],
  ["纽卡斯尔", "Newcastle upon Tyne", "GB"],
  ["温莎", "Windsor", "GB"],
  ["诺里奇", "Norwich", "GB"],
  ["莱斯特", "Leicester", "GB"],
  ["雷丁", "Reading", "GB"],
  ["尼斯", "Nice", "FR"],
  ["图卢兹", "Toulouse", "FR"],
  ["波尔多", "Bordeaux", "FR"],
  ["里尔", "Lille", "FR"],
  ["南特", "Nantes", "FR"],
  ["斯特拉斯堡", "Strasbourg", "FR"],
  ["蒙彼利埃", "Montpellier", "FR"],
  ["戛纳", "Cannes", "FR"],
  ["艾克斯", "Aix-en-Provence", "FR"],
  ["格勒诺布尔", "Grenoble", "FR"],
  ["雷恩", "Rennes", "FR"],
  ["第戎", "Dijon", "FR"],
  ["鲁昂", "Rouen", "FR"],
  ["南锡", "Nancy", "FR"],
  ["阿维尼翁", "Avignon", "FR"],
  ["比亚里茨", "Biarritz", "FR"],
  ["科隆", "Koln", "DE"],
  ["斯图加特", "Stuttgart", "DE"],
  ["杜塞尔多夫", "Dusseldorf", "DE"],
  ["多特蒙德", "Dortmund", "DE"],
  ["埃森", "Essen", "DE"],
  ["莱比锡", "Leipzig", "DE"],
  ["德累斯顿", "Dresden", "DE"],
  ["纽伦堡", "Nuremberg", "DE"],
  ["汉诺威", "Hannover", "DE"],
  ["不来梅", "Bremen", "DE"],
  ["波恩", "Bonn", "DE"],
  ["海德堡", "Heidelberg", "DE"],
  ["亚琛", "Aachen", "DE"],
  ["弗赖堡", "Freiburg", "DE"],
  ["哥廷根", "Gottingen", "DE"],
  ["卡尔斯鲁厄", "Karlsruhe", "DE"],
  ["曼海姆", "Mannheim", "DE"],
  ["维尔茨堡", "Wurzburg", "DE"],
  ["特里尔", "Trier", "DE"],
  ["罗斯托克", "Rostock", "DE"],
  ["明斯特", "Munster", "DE"],
  ["杜伊斯堡", "Duisburg", "DE"],
  ["波茨坦", "Potsdam", "DE"],
  ["雷根斯堡", "Regensburg", "DE"],
  ["乌尔姆", "Ulm", "DE"],
  ["巴塞尔", "Basel", "CH"],
  ["洛桑", "Lausanne", "CH"],
  ["卢塞恩", "Luzern", "CH"],
  ["因特拉肯", "Interlaken", "CH"],
  ["蒙特勒", "Montreux", "CH"],
  ["采尔马特", "Zermatt", "CH"],
  ["卢加诺", "Lugano", "CH"],
  ["萨尔茨堡", "Salzburg", "AT"],
  ["因斯布鲁克", "Innsbruck", "AT"],
  ["格拉茨", "Graz", "AT"],
  ["林茨", "Linz", "AT"],
  ["哈尔施塔特", "Hallstatt", "AT"],
  ["鹿特丹", "Rotterdam", "NL"],
  ["海牙", "The Hague", "NL"],
  ["乌得勒支", "Utrecht", "NL"],
  ["埃因霍温", "Eindhoven", "NL"],
  ["格罗宁根", "Groningen", "NL"],
  ["莱顿", "Leiden", "NL"],
  ["代尔夫特", "Delft", "NL"],
  ["马斯特里赫特", "Maastricht", "NL"],
  ["安特卫普", "Antwerp", "BE"],
  ["根特", "Gent", "BE"],
  ["布鲁日", "Brugge", "BE"],
  ["列日", "Liege", "BE"],
  ["鲁汶", "Leuven", "BE"],
  ["瓦伦西亚", "Valencia", "ES"],
  ["塞维利亚", "Seville", "ES"],
  ["格拉纳达", "Granada", "ES"],
  ["毕尔巴鄂", "Bilbao", "ES"],
  ["马拉加", "Malaga", "ES"],
  ["萨拉曼卡", "Salamanca", "ES"],
  ["萨拉戈萨", "Zaragoza", "ES"],
  ["帕尔马", "Palma", "ES"],
  ["科尔多瓦", "Cordoba", "ES"],
  ["托莱多", "Toledo", "ES"],
  ["圣塞巴斯蒂安", "San Sebastian", "ES"],
  ["阿利坎特", "Alicante", "ES"],
  ["波尔图", "Porto", "PT"],
  ["辛特拉", "Sintra", "PT"],
  ["法鲁", "Faro", "PT"],
  ["科英布拉", "Coimbra", "PT"],
  ["布拉加", "Braga", "PT"],
  ["丰沙尔", "Funchal", "PT"],
  ["佛罗伦萨", "Florence", "IT"],
  ["那不勒斯", "Naples", "IT"],
  ["都灵", "Turin", "IT"],
  ["博洛尼亚", "Bologna", "IT"],
  ["热那亚", "Genoa", "IT"],
  ["巴勒莫", "Palermo", "IT"],
  ["比萨", "Pisa", "IT"],
  ["维罗纳", "Verona", "IT"],
  ["锡耶纳", "Siena", "IT"],
  ["帕多瓦", "Padua", "IT"],
  ["的里雅斯特", "Trieste", "IT"],
  ["卡塔尼亚", "Catania", "IT"],
  ["巴里", "Bari", "IT"],
  ["科莫", "Como", "IT"],
  ["阿马尔菲", "Amalfi", "IT"],
  ["索伦托", "Sorrento", "IT"],
  ["博尔扎诺", "Bolzano", "IT"],
  ["佩鲁贾", "Perugia", "IT"],
  ["摩德纳", "Modena", "IT"],
  ["帕尔马", "Parma", "IT"],
  ["塞萨洛尼基", "Thessaloniki", "GR"],
  ["圣托里尼", "Fira", "GR", "圣托里尼"],
  ["米科诺斯", "Mykonos", "GR"],
  ["伊拉克利翁", "Heraklion", "GR"],
  ["罗得", "Rhodes", "GR"],
  ["帕特雷", "Patra", "GR"],
  ["哈尼亚", "Chania", "GR"],
  ["哥德堡", "Gothenburg", "SE"],
  ["马尔默", "Malmo", "SE"],
  ["乌普萨拉", "Uppsala", "SE"],
  ["卑尔根", "Bergen", "NO"],
  ["特罗姆瑟", "Tromso", "NO"],
  ["斯塔万格", "Stavanger", "NO"],
  ["奥胡斯", "Aarhus", "DK"],
  ["欧登塞", "Odense", "DK"],
  ["坦佩雷", "Tampere", "FI"],
  ["图尔库", "Turku", "FI"],
  ["罗瓦涅米", "Rovaniemi", "FI"],
  ["雷克雅未克", "Reykjavik", "IS"],
  ["阿克雷里", "Akureyri", "IS"],
  ["科克", "Cork", "IE"],
  ["高威", "Galway", "IE"],
  ["利默里克", "Limerick", "IE"],
  ["克拉科夫", "Krakow", "PL"],
  ["格但斯克", "Gdansk", "PL"],
  ["弗罗茨瓦夫", "Wroclaw", "PL"],
  ["波兹南", "Poznan", "PL"],
  ["罗兹", "Lodz", "PL"],
  ["卡托维兹", "Katowice", "PL"],
  ["托伦", "Torun", "PL"],
  ["布尔诺", "Brno", "CZ"],
  ["俄斯特拉发", "Ostrava", "CZ"],
  ["比尔森", "Pilsen", "CZ"],
  ["卡罗维发利", "Karlovy Vary", "CZ"],
  ["捷克克鲁姆洛夫", "Cesky Krumlov", "CZ"],
  ["德布勒森", "Debrecen", "HU"],
  ["塞格德", "Szeged", "HU"],
  ["佩奇", "Pecs", "HU"],
  ["杰尔", "Gyor", "HU"],
  ["布加勒斯特", "Bucharest", "RO"],
  ["克卢日-纳波卡", "Cluj-Napoca", "RO"],
  ["蒂米什瓦拉", "Timisoara", "RO"],
  ["布拉索夫", "Brasov", "RO"],
  ["康斯坦察", "Constanta", "RO"],
  ["锡比乌", "Sibiu", "RO"],
  ["索非亚", "Sofia", "BG"],
  ["普罗夫迪夫", "Plovdiv", "BG"],
  ["瓦尔纳", "Varna", "BG"],
  ["布尔加斯", "Burgas", "BG"],
  ["萨格勒布", "Zagreb", "HR"],
  ["斯普利特", "Split", "HR"],
  ["杜布罗夫尼克", "Dubrovnik", "HR"],
  ["扎达尔", "Zadar", "HR"],
  ["里耶卡", "Rijeka", "HR"],
  ["普拉", "Pula", "HR"],
  ["卢布尔雅那", "Ljubljana", "SI"],
  ["马里博尔", "Maribor", "SI"],
  ["布莱德", "Bled", "SI"],
  ["布拉迪斯拉发", "Bratislava", "SK"],
  ["科希策", "Kosice", "SK"],
  ["贝尔格莱德", "Belgrade", "RS"],
  ["诺维萨德", "Novi Sad", "RS"],
  ["尼什", "Nis", "RS"],
  ["萨拉热窝", "Sarajevo", "BA"],
  ["莫斯塔尔", "Mostar", "BA"],
  ["波德戈里察", "Podgorica", "ME"],
  ["科托尔", "Kotor", "ME"],
  ["布德瓦", "Budva", "ME"],
  ["地拉那", "Tirana", "AL"],
  ["斯科普里", "Skopje", "MK"],
  ["奥赫里德", "Ohrid", "MK"],
  ["瓦莱塔", "Valletta", "MT"],
  ["尼科西亚", "Nicosia", "CY"],
  ["利马索尔", "Limassol", "CY"],
  ["拉纳卡", "Larnaca", "CY"],
  ["帕福斯", "Paphos", "CY"],
  ["安道尔城", "Andorra la Vella", "AD"],
  ["瓦杜兹", "Vaduz", "LI"],
  ["摩纳哥", "Monaco", "MC"],
  ["符拉迪沃斯托克", "Vladivostok", "RU"],
  ["海参崴", "Vladivostok", "RU", "符拉迪沃斯托克"],
  ["伊尔库茨克", "Irkutsk", "RU"],
  ["新西伯利亚", "Novosibirsk", "RU"],
  ["叶卡捷琳堡", "Yekaterinburg", "RU"],
  ["喀山", "Kazan", "RU"],
  ["索契", "Sochi", "RU"],
  ["摩尔曼斯克", "Murmansk", "RU"],
  ["加里宁格勒", "Kaliningrad", "RU"],
  ["哈巴罗夫斯克", "Khabarovsk", "RU"],
  ["克拉斯诺亚尔斯克", "Krasnoyarsk", "RU"],
  ["下诺夫哥罗德", "Nizhniy Novgorod", "RU"],
  ["萨马拉", "Samara", "RU"],
  ["顿河畔罗斯托夫", "Rostov-on-Don", "RU"],
  ["利沃夫", "Lviv", "UA"],
  ["敖德萨", "Odesa", "UA"],
  ["哈尔科夫", "Kharkiv", "UA"],
  ["明斯克", "Minsk", "BY"],
  ["基希讷乌", "Chisinau", "MD"],
  ["第比利斯", "Tbilisi", "GE"],
  ["巴统", "Batumi", "GE"],
  ["埃里温", "Yerevan", "AM"],
  ["巴库", "Baku", "AZ"],
  ["阿拉木图", "Almaty", "KZ"],
  ["阿斯塔纳", "Astana", "KZ"],
  ["撒马尔罕", "Samarkand", "UZ"],
  ["布哈拉", "Bukhara", "UZ"],
  ["塔什干", "Tashkent", "UZ"],
  ["乌兰巴托", "Ulan Bator", "MN"],
  ["圣迭戈", "San Diego", "US"],
  ["圣何塞", "San Jose", "US"],
  ["奥斯汀", "Austin", "US"],
  ["波特兰", "Portland", "US"],
  ["奥兰多", "Orlando", "US"],
  ["坦帕", "Tampa", "US"],
  ["纳什维尔", "Nashville", "US"],
  ["明尼阿波利斯", "Minneapolis", "US"],
  ["圣路易斯", "St. Louis", "US"],
  ["克利夫兰", "Cleveland", "US"],
  ["匹兹堡", "Pittsburgh", "US"],
  ["辛辛那提", "Cincinnati", "US"],
  ["堪萨斯城", "Kansas City", "US"],
  ["印第安纳波利斯", "Indianapolis", "US"],
  ["哥伦布", "Columbus", "US"],
  ["巴尔的摩", "Baltimore", "US"],
  ["纽黑文", "New Haven", "US"],
  ["普林斯顿", "Princeton", "US"],
  ["伊萨卡", "Ithaca", "US"],
  ["安娜堡", "Ann Arbor", "US"],
  ["麦迪逊", "Madison", "US"],
  ["香槟", "Champaign", "US"],
  ["伯克利", "Berkeley", "US"],
  ["帕洛阿尔托", "Palo Alto", "US"],
  ["尔湾", "Irvine", "US"],
  ["萨克拉门托", "Sacramento", "US"],
  ["盐湖城", "Salt Lake City", "US"],
  ["菲尼克斯", "Phoenix", "US"],
  ["安克雷奇", "Anchorage", "US"],
  ["火奴鲁鲁", "Honolulu", "US", "檀香山"],
  ["魁北克", "Quebec", "CA"],
  ["温尼伯", "Winnipeg", "CA"],
  ["哈利法克斯", "Halifax", "CA"],
  ["基奇纳", "Kitchener", "CA"],
  ["滑铁卢", "Waterloo", "CA"],
  ["金斯顿", "Kingston", "CA"],
  ["萨斯卡通", "Saskatoon", "CA"],
  ["里贾纳", "Regina", "CA"],
  ["班夫", "Banff", "CA"],
  ["惠斯勒", "Whistler", "CA"],
  ["尼亚加拉瀑布城", "Niagara Falls", "CA"],
  ["坎昆", "Cancun", "MX"],
  ["瓜达拉哈拉", "Guadalajara", "MX"],
  ["蒙特雷", "Monterrey", "MX"],
  ["蒂华纳", "Tijuana", "MX"],
  ["巴亚尔塔港", "Puerto Vallarta", "MX"],
  ["圣米格尔-德阿连德", "San Miguel de Allende", "MX"],
  ["梅里达", "Merida", "MX"],
  ["瓦哈卡", "Oaxaca", "MX"],
  ["哈瓦那", "Havana", "CU"],
  ["巴拉德罗", "Varadero", "CU"],
  ["圣地亚哥-德古巴", "Santiago de Cuba", "CU"],
  ["金斯敦", "Kingston", "JM"],
  ["蒙特哥贝", "Montego Bay", "JM"],
  ["圣多明各", "Santo Domingo", "DO"],
  ["蓬塔卡纳", "Punta Cana", "DO"],
  ["拿骚", "Nassau", "BS"],
  ["危地马拉城", "Guatemala City", "GT"],
  ["巴拿马城", "Panama City", "PA"],
  ["圣何塞", "San Jose", "CR", "圣何塞"],
  ["瓜亚基尔", "Guayaquil", "EC"],
  ["基多", "Quito", "EC"],
  ["昆卡", "Cuenca", "EC"],
  ["拉巴斯", "La Paz", "BO"],
  ["苏克雷", "Sucre", "BO"],
  ["圣克鲁斯", "Santa Cruz de la Sierra", "BO"],
  ["乌尤尼", "Uyuni", "BO"],
  ["蒙得维的亚", "Montevideo", "UY"],
  ["埃斯特角城", "Punta del Este", "UY"],
  ["亚松森", "Asuncion", "PY"],
  ["加拉加斯", "Caracas", "VE"],
  ["麦德林", "Medellin", "CO"],
  ["卡利", "Cali", "CO"],
  ["卡塔赫纳", "Cartagena", "CO"],
  ["库斯科", "Cusco", "PE"],
  ["阿雷基帕", "Arequipa", "PE"],
  ["特鲁希略", "Trujillo", "PE"],
  ["瓦尔帕莱索", "Valparaiso", "CL"],
  ["康塞普西翁", "Concepcion", "CL"],
  ["蓬塔阿雷纳斯", "Punta Arenas", "CL"],
  ["萨尔瓦多", "Salvador", "BR"],
  ["福塔莱萨", "Fortaleza", "BR"],
  ["累西腓", "Recife", "BR"],
  ["贝洛奥里藏特", "Belo Horizonte", "BR"],
  ["库里蒂巴", "Curitiba", "BR"],
  ["阿雷格里港", "Porto Alegre", "BR"],
  ["玛瑙斯", "Manaus", "BR"],
  ["弗洛里亚诺波利斯", "Florianopolis", "BR"],
  ["门多萨", "Mendoza", "AR"],
  ["乌斯怀亚", "Ushuaia", "AR"],
  ["罗萨里奥", "Rosario", "AR"],
  ["萨尔塔", "Salta", "AR"],
  ["黄金海岸", "Gold Coast", "AU"],
  ["凯恩斯", "Cairns", "AU"],
  ["霍巴特", "Hobart", "AU"],
  ["达尔文", "Darwin", "AU"],
  ["朗塞斯顿", "Launceston", "AU"],
  ["卧龙岗", "Wollongong", "AU"],
  ["吉朗", "Geelong", "AU"],
  ["爱丽斯泉", "Alice Springs", "AU"],
  ["基督城", "Christchurch", "NZ"],
  ["皇后镇", "Queenstown", "NZ"],
  ["达尼丁", "Dunedin", "NZ"],
  ["陶朗加", "Tauranga", "NZ"],
  ["罗托鲁瓦", "Rotorua", "NZ"],
  ["尼尔森", "Nelson", "NZ"],
  ["苏瓦", "Suva", "FJ"],
  ["楠迪", "Nadi", "FJ"],
  ["路易港", "Port Louis", "MU"],
  ["塔那那利佛", "Antananarivo", "MG"],
  ["麦纳麦", "Manama", "BH"]
];

for (const [name, placeEn, countryCode, displayName] of City_Extra) {
  if (Overseas_Exonym_Map.has(name)) continue;
  Overseas_Exonym_Map.set(name, { displayName: displayName || name, placeEn, countryCode });
}

for (const spec of Country_Spec_List) {
  if (!spec.capital || Overseas_Exonym_Map.has(spec.capital)) continue;
  Overseas_Exonym_Map.set(spec.capital, {
    displayName: spec.capital,
    placeEn: spec.capitalEn || spec.capital,
    countryCode: spec.code
  });
}

const Foreign_Cn_City_Seed = [
  "马尼拉", "宿务", "雅加达", "泗水", "吉隆坡", "曼谷", "金边", "万象", "仰光", "科伦坡",
  "加德满都", "达卡", "孟买", "新德里", "德里", "班加罗尔", "加尔各答", "卡拉奇", "开罗", "德黑兰",
  "迪拜", "多哈", "利雅得", "特拉维夫", "伊斯坦布尔", "莫斯科", "圣彼得堡", "基辅", "华沙",
  "布拉格", "布达佩斯", "维也纳", "柏林", "慕尼黑", "汉堡", "法兰克福", "巴黎", "马赛",
  "伦敦", "曼彻斯特", "爱丁堡", "都柏林", "阿姆斯特丹", "布鲁塞尔", "苏黎世", "日内瓦",
  "马德里", "巴塞罗那", "里斯本", "罗马", "米兰", "威尼斯", "雅典", "斯德哥尔摩", "奥斯陆",
  "哥本哈根", "赫尔辛基", "东京", "东京都", "大阪", "大阪府", "京都", "名古屋", "福冈", "札幌",
  "纽约", "华盛顿", "波士顿", "芝加哥", "西雅图", "洛杉矶", "旧金山", "拉斯维加斯", "迈阿密",
  "休斯顿", "达拉斯", "丹佛", "亚特兰大", "费城", "底特律", "檀香山", "温哥华", "多伦多", "渥太华",
  "蒙特利尔", "卡尔加里", "埃德蒙顿", "悉尼", "墨尔本", "布里斯班", "珀斯", "阿德莱德", "奥克兰",
  "惠灵顿", "墨西哥城", "圣保罗", "里约热内卢", "布宜诺斯艾利斯", "圣地亚哥", "利马", "波哥大"
];

const Foreign_City_Name_Set = new Set();
const Cn_En_Place_Set = new Set();
const Foreign_En_Place_Set = new Set();

for (const city of Foreign_Cn_City_Seed) {
  Foreign_City_Name_Set.add(city);
  Foreign_City_Name_Set.add(Strip_Cn_Admin_Tail(city));
}

for (const entry of City_Abbrev_Map.values()) {
  if (Cn_Domain_Code_Set.has(entry.countryCode)) {
    Cn_En_Place_Set.add(entry.placeEn.toLowerCase());
    continue;
  }
  Foreign_City_Name_Set.add(entry.displayName);
  Foreign_City_Name_Set.add(Strip_Cn_Admin_Tail(entry.displayName));
  Foreign_En_Place_Set.add(entry.placeEn.toLowerCase());
}

for (const entry of Overseas_Exonym_Map.values()) {
  Foreign_City_Name_Set.add(entry.displayName);
  Foreign_City_Name_Set.add(Strip_Cn_Admin_Tail(entry.displayName));
  Foreign_En_Place_Set.add(entry.placeEn.toLowerCase());
}

for (const region of Foreign_Region_Seed) {
  for (const city of region.examples) {
    Foreign_City_Name_Set.add(city);
    Foreign_City_Name_Set.add(Strip_Cn_Admin_Tail(city));
  }
}

const En_Place_Display_Map = new Map();

const Index_En_Place = (placeEn, displayName) => {
  const key = String(placeEn ?? "").trim().toLowerCase();
  const name = String(displayName ?? "").trim();
  if (!key || !name || En_Place_Display_Map.has(key)) return;
  En_Place_Display_Map.set(key, name);
};

for (const entry of City_Abbrev_Map.values()) Index_En_Place(entry.placeEn, entry.displayName);
for (const entry of Overseas_Exonym_Map.values()) Index_En_Place(entry.placeEn, entry.displayName);

export function Resolve_Place_Display_Name(raw = "") {
  const key = String(raw ?? "").trim().toLowerCase();
  if (!key) return "";
  return En_Place_Display_Map.get(key) ?? "";
}

const Non_Settlement_Code_Set = new Set([
  "ADM1", "ADM1H", "ADM2", "ADM2H", "ADM3", "ADM3H", "ADM4", "ADM4H", "ADM5", "ADMD",
  "ISLF", "ISL", "ISLS", "PRK", "AIRF", "AIRH", "AIRP", "MT", "MTS", "HLL", "HLLS",
  "RGN", "AREA", "SEA", "LK", "STM", "CONT", "PCLI", "PCLD", "PCLF", "PCLIX", "PCLS"
]);

function Normalize_Space(text) {
  return String(text ?? "").trim().replace(/\s+/g, " ");
}

function Strip_Cn_Admin_Tail(text) {
  return String(text ?? "").replace(/(?:特别行政区|自治区|省|市)$/, "").trim();
}

const Suffix_Pat = /(?:特别行政区|特别自治市|特别市|广域市|自治州|自治区|自治县|自治旗|自治市|地区|省|市|府|縣|县)$/;

export function Strip_Suffix(text = "") {
  const raw = String(text ?? "").trim();
  if (raw.length > 2 && raw.endsWith("都")) return raw.slice(0, -1).trim();
  return raw.replace(Suffix_Pat, "").trim();
}

export function Normalize_City(text = "") {
  return Strip_Suffix(text).toLowerCase();
}

export function Normalize_Admin1_Label(value = "") {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  const parts = raw.split(/\s+(?:or|and)\s+|\s*[\/|]\s*|\s*[,，、]\s*/i).map((item) => item.trim()).filter(Boolean);
  const candidates = parts.length ? parts : [raw];
  const tw = candidates.find((item) => /^(?:中国|中國)?(?:台湾|臺灣|台灣)(?:省)?$/.test(item) || item === "中国台北" || item === "中國台北");
  if (tw) return "台湾省";
  return candidates[0] || raw;
}

export function Format_Admin1_Label(admin1 = "", countryCode = "") {
  const raw = Normalize_Admin1_Label(admin1);
  if (!raw) return "";
  const code = String(countryCode || "").trim().toUpperCase();
  if (code && code !== "CN") return raw;
  const formal = Cn_Province_Formal_Name.get(Strip_Cn_Admin_Tail(raw)) || Cn_Province_Formal_Name.get(raw);
  return formal || raw;
}

export function Resolve_Country_Spec(text = "") {
  const normalized = Normalize_Space(text).toLowerCase();
  if (!normalized) return null;
  return Country_By_Alias_Map.get(normalized) ?? Country_By_Code_Map.get(normalized.toUpperCase()) ?? null;
}

function Resolve_Place_Region(classified = {}) {
  const place = Normalize_Space(classified?.place || "");
  if (!place) return "";
  const spec = Resolve_Country_Spec(place);
  if (spec) return Cn_Domain_Code_Set.has(spec.code) ? "cn" : "global";
  const name = Strip_Cn_Admin_Tail(place);
  if (Foreign_City_Name_Set.has(name)) return "global";
  const enKey = place.toLowerCase();
  if (Cn_En_Place_Set.has(enKey)) return "cn";
  if (Foreign_En_Place_Set.has(enKey)) return "global";
  if (/^[\u4e00-\u9fa5]{2,}$/.test(name)) return "cn";
  return "";
}

export function Resolve_Query_Region(classified = {}, candidate = null) {
  const code = String(classified?.countryCode || "").trim().toUpperCase();
  if (code) return Cn_Domain_Code_Set.has(code) ? "cn" : "global";
  const spec = Resolve_Country_Spec(classified?.qualifier || "");
  if (spec) return Cn_Domain_Code_Set.has(spec.code) ? "cn" : "global";
  const candidateCode = String(candidate?.countryCode ?? candidate?.country_code ?? "").trim().toUpperCase();
  if (candidateCode) return Cn_Domain_Code_Set.has(candidateCode) ? "cn" : "global";
  const candidateSpec = Resolve_Country_Spec(candidate?.country || "");
  if (candidateSpec) return Cn_Domain_Code_Set.has(candidateSpec.code) ? "cn" : "global";
  return Resolve_Place_Region(classified);
}

export function Strip_Country_Prefix(raw = "") {
  const text = Normalize_Space(raw);
  if (!text) return null;
  for (const { alias, spec } of Country_Prefix_List) {
    const isAscii = /^[a-z0-9\s]+$/i.test(alias);
    if (isAscii) {
      const lower = text.toLowerCase();
      if (!lower.startsWith(alias.toLowerCase())) continue;
      const tail = text.slice(alias.length);
      if (!tail || !/^[\s,，、·・]+/.test(tail)) continue;
      const rest = tail.replace(/^[\s,，、·・]+/, "").trim();
      if (rest) return { spec, qualifier: alias, rest };
      continue;
    }
    if (!text.startsWith(alias)) continue;
    const rest = text.slice(alias.length).replace(/^[\s,，、·・的]+/, "").trim();
    if (rest.length >= 2) return { spec, qualifier: alias, rest };
  }
  return null;
}

export function Match_Blocked_Region(rawInput = "") {
  const raw = typeof rawInput === "object" && rawInput !== null ? rawInput.place || rawInput.query : rawInput;
  const text = Normalize_Space(raw);
  if (!text) return null;
  const direct = Blocked_Region_Map.get(text.toLowerCase());
  if (direct) return direct.countryCode === "TW" ? null : direct;
  const prefixed = Strip_Country_Prefix(text);
  if (!prefixed) return null;
  const nested = Blocked_Region_Map.get(prefixed.rest.toLowerCase());
  if (!nested) return null;
  if (nested.countryCode === "TW") return null;
  if (nested.countryCode && prefixed.spec.code && nested.countryCode !== prefixed.spec.code) return null;
  return nested;
}

export function Format_Region_Blocked_Copy(region = {}) {
  const name = String(region.name || "该地区").trim();
  const kindLabel = String(region.kindLabel || "省级行政区").trim();
  const examples = Array.isArray(region.examples) ? region.examples.filter(Boolean).slice(0, 2) : [];
  const sampleText = examples.length ? `，例如 ${examples.map((city) => `#${city}天气`).join(" 或 ")}` : "";
  return `「${name}」是${kindLabel}，不能直接查整片区域天气；发具体城市名就行${sampleText}。`;
}

export function Resolve_Region_Capital(region = {}) {
  const examples = Array.isArray(region.examples) ? region.examples.filter(Boolean) : [];
  return Normalize_Space(region.capital || examples[0] || "");
}

export function Resolve_Place_Alias(raw = "", countryCode = "") {
  const text = Normalize_Space(raw);
  if (!text) return null;
  const lower = text.toLowerCase();
  const abbrev = City_Abbrev_Map.get(lower);
  if (abbrev && (!countryCode || abbrev.countryCode === countryCode)) {
    return abbrev;
  }
  const exonym = Overseas_Exonym_Map.get(text);
  if (exonym && (!countryCode || exonym.countryCode === countryCode)) {
    return exonym;
  }
  return null;
}

export function Parse_Place_Query(rawInput = "") {
  if (rawInput && typeof rawInput === "object") {
    const rawPlace = Normalize_Space(rawInput.place ?? rawInput.query ?? "");
    const countrySpec = rawInput.countryCode ? Country_By_Code_Map.get(String(rawInput.countryCode).toUpperCase()) ?? null : Resolve_Country_Spec(rawInput.qualifier);
    const alias = Resolve_Place_Alias(rawPlace, countrySpec?.code || "");
    return {
      raw: Normalize_Space(rawInput.query ?? rawPlace),
      place: rawPlace,
      placeEn: Normalize_Space(rawInput.placeEn || alias?.placeEn || ""),
      displayName: Normalize_Space(rawInput.displayName || alias?.displayName || ""),
      qualifier: Normalize_Space(rawInput.qualifier || alias?.qualifier || countrySpec?.zhName || ""),
      countryCode: String(rawInput.countryCode || alias?.countryCode || countrySpec?.code || "").toUpperCase(),
      adminTokens: Array.isArray(rawInput.adminTokens) ? rawInput.adminTokens : []
    };
  }
  const text = Normalize_Space(rawInput);
  if (!text) {
    return { raw: "", place: "", placeEn: "", displayName: "", qualifier: "", countryCode: "", adminTokens: [] };
  }
  const directAlias = Resolve_Place_Alias(text);
  if (directAlias) {
    const aliasSpec = Country_By_Code_Map.get(directAlias.countryCode);
    return {
      raw: text,
      place: directAlias.displayName || text,
      placeEn: directAlias.placeEn || "",
      displayName: directAlias.displayName || "",
      qualifier: directAlias.qualifier || aliasSpec?.zhName || "",
      countryCode: directAlias.countryCode || "",
      adminTokens: []
    };
  }
  const twMatch = /^(臺灣省|台灣省|台湾省|臺灣|台灣|台湾)(.*)$/.exec(text);
  if (twMatch) {
    const twRest = twMatch[2].replace(/^[\s,，、·・的]+/, "").trim();
    if (!twRest) {
      return { raw: text, place: "台北", placeEn: "Taipei", displayName: "台北", qualifier: "台湾", countryCode: "TW", adminTokens: [] };
    }
    const twAlias = Resolve_Place_Alias(twRest, "TW") || Resolve_Place_Alias(Strip_Cn_Admin_Tail(twRest), "TW");
    return {
      raw: text,
      place: twRest,
      placeEn: twAlias?.placeEn || "",
      displayName: twAlias?.displayName || "",
      qualifier: "台湾",
      countryCode: "TW",
      adminTokens: []
    };
  }
  const countrySpec = Resolve_Country_Spec(text);
  if (countrySpec?.capital) {
    const capitalAlias = Resolve_Place_Alias(countrySpec.capital, countrySpec.code);
    return {
      raw: text,
      place: countrySpec.capital,
      placeEn: capitalAlias?.placeEn || countrySpec.capitalEn || "",
      displayName: capitalAlias?.displayName || countrySpec.capital,
      qualifier: countrySpec.zhName,
      countryCode: countrySpec.code,
      adminTokens: []
    };
  }
  const prefixed = Strip_Country_Prefix(text);
  if (prefixed) {
    if (prefixed.spec.code === "CN") {
      for (const { prefix, entry } of Cn_Province_Prefix_List) {
        if (!prefixed.rest.startsWith(prefix) || prefixed.rest === prefix) continue;
        const innerRest = prefixed.rest.slice(prefix.length).replace(/^[\s,，、·・的]+/, "").trim();
        if (innerRest.length >= 2) {
          return {
            raw: text,
            place: innerRest,
            placeEn: "",
            displayName: "",
            qualifier: prefixed.spec.zhName,
            countryCode: "CN",
            adminTokens: [Strip_Cn_Admin_Tail(entry.name)]
          };
        }
      }
    }
    const restAlias = Resolve_Place_Alias(prefixed.rest, prefixed.spec.code);
    return {
      raw: text,
      place: prefixed.rest,
      placeEn: restAlias?.placeEn || "",
      displayName: restAlias?.displayName || "",
      qualifier: prefixed.spec.zhName,
      countryCode: prefixed.spec.code,
      adminTokens: []
    };
  }
  for (const { prefix, entry } of Cn_Province_Prefix_List) {
    if (!text.startsWith(prefix) || text === prefix) continue;
    const rest = text.slice(prefix.length).replace(/^[\s,，、·・的]+/, "").trim();
    if (rest.length >= 2) {
      return {
        raw: text,
        place: rest,
        placeEn: "",
        displayName: "",
        qualifier: entry.name,
        countryCode: "CN",
        adminTokens: [Strip_Cn_Admin_Tail(entry.name)]
      };
    }
  }
  const cnEn = Resolve_Cn_City_En(text);
  return { raw: text, place: text, placeEn: cnEn || "", displayName: "", qualifier: "", countryCode: "", adminTokens: [] };
}

export function isPlaceFeature(candidate = {}) {
  const code = String(candidate.featureCode ?? candidate.feature_code ?? "").trim().toUpperCase();
  if (!code) return true;
  if (code.startsWith("PPL") || code === "STLMT") return true;
  return !Non_Settlement_Code_Set.has(code);
}

export function isCountryMatch(candidate = {}, countryCode = "", qualifier = "") {
  const code = String(countryCode || "").trim().toUpperCase();
  const candCode = String(candidate.countryCode ?? candidate.country_code ?? "").trim().toUpperCase();
  if (code && candCode) return candCode === code;
  const spec = code ? Country_By_Code_Map.get(code) : Resolve_Country_Spec(qualifier);
  const haystack = [candidate.country, candidate.admin1, candidate.admin2, candidate.admin3, candidate.label]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  if (!haystack) return true;
  if (spec) return spec.aliases.some((alias) => haystack.includes(alias.toLowerCase()));
  const q = Normalize_Space(qualifier).toLowerCase();
  return q ? haystack.includes(q) : true;
}

function Conflict_Specs(spec) {
  return Country_Spec_List.filter((item) => {
    if (item.code === spec.code) return false;
    if (item.code === "CN" && Cn_Domain_Code_Set.has(spec.code)) return false;
    if (Cn_Domain_Code_Set.has(item.code) && spec.code === "CN") return false;
    return true;
  });
}

function Fold_Tw_Text(text = "") {
  return String(text ?? "").replaceAll("臺", "台");
}

export function isLabelClash(label = "", countryCode = "", qualifier = "") {
  const textRaw = String(label || "").toLowerCase();
  if (!textRaw) return false;
  const code = String(countryCode || "").trim().toUpperCase();
  const spec = code ? Country_By_Code_Map.get(code) : Resolve_Country_Spec(qualifier);
  if (!spec) return false;
  const text = spec.code === "TW" ? Fold_Tw_Text(textRaw) : textRaw;
  const hasAlias = (alias, valueText, valueCode) => {
    const folded = valueCode === "TW" || spec.code === "TW" ? Fold_Tw_Text(alias) : alias;
    return folded.length >= 2 && valueText.includes(folded.toLowerCase());
  };
  if (spec.aliases.some((alias) => hasAlias(alias, text, spec.code))) return false;
  return Conflict_Specs(spec).some((other) =>
    other.aliases.some((alias) => !/^[a-z]{2}$/i.test(alias) && alias.length >= 2 && hasAlias(alias, text, other.code))
  );
}

export function isLabelMatch(label = "", countryCode = "", qualifier = "") {
  const textRaw = String(label || "").toLowerCase();
  if (!textRaw) return false;
  const code = String(countryCode || "").trim().toUpperCase();
  const spec = code ? Country_By_Code_Map.get(code) : Resolve_Country_Spec(qualifier);
  if (spec) {
    const text = spec.code === "TW" ? Fold_Tw_Text(textRaw) : textRaw;
    if (spec.aliases.some((alias) => {
      const folded = spec.code === "TW" ? Fold_Tw_Text(alias) : alias;
      return folded.length >= 2 && text.includes(folded.toLowerCase());
    })) return true;
    return !isLabelClash(textRaw, code, qualifier);
  }
  const q = Normalize_Space(qualifier).toLowerCase();
  return q ? textRaw.includes(q) : true;
}

export default {
  Cn_Domain_Code_Set,
  Resolve_Country_Spec,
  Resolve_Query_Region,
  Strip_Country_Prefix,
  Match_Blocked_Region,
  Format_Region_Blocked_Copy,
  Resolve_Region_Capital,
  Resolve_Place_Alias,
  Resolve_Place_Display_Name,
  Parse_Place_Query,
  isPlaceFeature,
  isCountryMatch,
  isLabelClash,
  isLabelMatch,
  Strip_Suffix,
  Normalize_City,
  Format_Admin1_Label
};
