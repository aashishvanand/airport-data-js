/**
 * City and airport names in non-Latin scripts, for search.
 * Airport names come from OurAirports (scripts/build_local_names.ts); the city names of
 * major destinations are listed here by IATA city code, or airport code where the dataset
 * has no city code.
 * @internal
 */

import airportNames from './local_names.data.json';

const CITY_NAMES: Record<string, string[]> = {
    // Japanese
    TYO: ['東京', 'とうきょう', 'トウキョウ', '东京', '도쿄', 'Токио', 'طوكيو', 'โตเกียว'],
    OSA: ['大阪', 'おおさか', '오사카', 'Осака', 'โอซาก้า'],
    NGO: ['名古屋', '나고야'], SPK: ['札幌', '삿포로'], FUK: ['福岡', '福冈', '후쿠오카'],
    OKA: ['沖縄', '那覇', '冲绳', '오키나와'], KOJ: ['鹿児島'], SDJ: ['仙台'], HIJ: ['広島'],
    // Chinese
    BJS: ['北京', 'ペキン', '베이징', 'Пекин', 'بكين', 'ปักกิ่ง'], SHA: ['上海', 'シャンハイ', '상하이', 'Шанхай', 'شنغهاي', 'เซี่ยงไฮ้'],
    CAN: ['广州', '廣州', '광저우', 'Гуанчжоу'], SZX: ['深圳', '선전'], HKG: ['香港', 'ホンコン', '홍콩', 'Гонконг', 'هونغ كونغ', 'ฮ่องกง'],
    MFM: ['澳门', '澳門', 'マカオ', '마카오'], TPE: ['台北', '臺北', '타이베이', 'Тайбэй', 'ไทเป'], KHH: ['高雄'], RMQ: ['台中', '臺中'],
    CTU: ['成都'], CKG: ['重庆', '重慶'], HGH: ['杭州'], NKG: ['南京'], WUH: ['武汉', '武漢'], XIY: ['西安'],
    KMG: ['昆明'], XMN: ['厦门', '廈門'], TAO: ['青岛', '青島'], TSN: ['天津'], CSX: ['长沙', '長沙'], CGO: ['郑州', '鄭州'],
    SHE: ['沈阳', '瀋陽'], DLC: ['大连', '大連'], HRB: ['哈尔滨', '哈爾濱'], URC: ['乌鲁木齐', '烏魯木齊'], SYX: ['三亚', '三亞'], HAK: ['海口'],
    // Korean
    SEL: ['서울', 'ソウル', '首尔', '首爾', 'Сеул', 'سيول', 'โซล'], PUS: ['부산', '釜山', 'プサン'], CJU: ['제주', '济州', '濟州', '済州'], TAE: ['대구'],
    // Russian, Ukrainian and other Cyrillic
    MOW: ['Москва', 'モスクワ', '莫斯科', '모스크바', 'موسكو'], LED: ['Санкт-Петербург', 'Петербург', 'Ленинград', '圣彼得堡'],
    OVB: ['Новосибирск'], SVX: ['Екатеринбург'], KZN: ['Казань'], AER: ['Сочи'], VVO: ['Владивосток'], KRR: ['Краснодар'],
    UFA: ['Уфа'], KUF: ['Самара'], IKT: ['Иркутск'], KJA: ['Красноярск'], KHV: ['Хабаровск'], KGD: ['Калининград'],
    IEV: ['Київ', 'Киев', '基辅'], LWO: ['Львів', 'Львов'], ODS: ['Одеса', 'Одесса'], HRK: ['Харків', 'Харьков'],
    MSQ: ['Мінск', 'Минск'], SOF: ['София'], VAR: ['Варна'], BEG: ['Београд', 'Белград'], SKP: ['Скопје', 'Скопье'],
    ALA: ['Алматы', 'Алма-Ата'], NQZ: ['Астана'], TAS: ['Ташкент'], BSZ: ['Бишкек'], DYU: ['Душанбе'], ULN: ['Улаанбаатар', 'Улан-Батор'],
    // Arabic, Persian and Urdu
    DXB: ['دبي', 'دبی', 'Дубай', '迪拜', '杜拜', 'ドバイ', '두바이', 'दुबई', 'ดูไบ'], AUH: ['أبوظبي', 'أبو ظبي', 'Абу-Даби', '阿布扎比', 'アブダビ'],
    SHJ: ['الشارقة'], DOH: ['الدوحة', 'Доха', '多哈', 'ドーハ', '도하'], RUH: ['الرياض', 'Эр-Рияд'], JED: ['جدة', 'Джидда'], MED: ['المدينة المنورة'],
    DMM: ['الدمام'], KWI: ['الكويت'], BAH: ['البحرين', 'المنامة'], MCT: ['مسقط'], AMM: ['عمان', 'عمّان'], BEY: ['بيروت', 'Бейрут'],
    DAM: ['دمشق'], BGW: ['بغداد'], CAI: ['القاهرة', 'Каир', '开罗', 'カイロ', '카이로'], ALY: ['الإسكندرية'], HRG: ['الغردقة', 'Хургада'], SSH: ['شرم الشيخ', 'Шарм-эль-Шейх'],
    TUN: ['تونس'], ALG: ['الجزائر'], CMN: ['الدار البيضاء'], RAK: ['مراكش'], RBA: ['الرباط'], MJI: ['طرابلس'], KRT: ['الخرطوم'],
    THR: ['تهران', 'طهران', 'Тегеран'], MHD: ['مشهد'], KHI: ['کراچی', 'كراتشي'], LHE: ['لاہور', 'لاهور'], ISB: ['اسلام آباد'],
    // Hebrew, Greek, Georgian and Armenian
    TLV: ['תל אביב', 'Тель-Авив', 'تل أبيب'], ETM: ['אילת'], ATH: ['Αθήνα', 'Афины', '雅典', 'アテネ', '아테네'], SKG: ['Θεσσαλονίκη', 'Салоники'],
    HER: ['Ηράκλειο'], RHO: ['Ρόδος'], TBS: ['თბილისი', 'Тбилиси'], EVN: ['Երևան', 'Ереван'], BAK: ['Баку'],
    // South and Southeast Asian scripts
    DEL: ['दिल्ली', 'नई दिल्ली', 'دہلی', 'Дели', '新德里', '德里', 'デリー', '델리'], BOM: ['मुंबई', 'मुम्बई', 'Мумбаи', '孟买', 'ムンバイ', '뭄바이'],
    BLR: ['ಬೆಂಗಳೂರು', 'बेंगलुरु', 'बैंगलोर'], MAA: ['சென்னை', 'चेन्नई'], HYD: ['హైదరాబాద్', 'हैदराबाद'], CCU: ['কলকাতা', 'कोलकाता'], COK: ['കൊച്ചി', 'कोच्चि'],
    TRV: ['തിരുവനന്തപുരം'], AMD: ['અમદાવાદ', 'अहमदाबाद'], PNQ: ['पुणे'], JAI: ['जयपुर'], LKO: ['लखनऊ'], DAC: ['ঢাকা'], KTM: ['काठमाडौं', 'काठमांडू'], CMB: ['කොළඹ', 'கொழும்பு'],
    BKK: ['กรุงเทพ', 'กรุงเทพมหานคร', 'Бангкок', '曼谷', 'バンコク', '방콕'], HKT: ['ภูเก็ต', 'Пхукет', '普吉', 'プーケット', '푸켓'], CNX: ['เชียงใหม่', '清迈', 'チェンマイ', '치앙마이'],
    // Other destinations, by their names in the languages above
    SIN: ['新加坡', 'シンガポール', '싱가포르', 'Сингапур', 'سنغافورة', 'சிங்கப்பூர்', 'สิงคโปร์'], KUL: ['吉隆坡', 'クアラルンプール', '쿠알라룸푸르', 'Куала-Лумпур'],
    SGN: ['胡志明市', 'ホーチミン', '호치민', 'Хошимин'], HAN: ['河内', 'ハノイ', '하노이', 'Ханой'], MNL: ['马尼拉', '馬尼拉', 'マニラ', '마닐라', 'Манила'], JKT: ['雅加达', '雅加達', 'ジャカルタ', '자카르타', 'Джакарта'],
    DPS: ['巴厘岛', '峇里島', 'バリ島', '발리', 'Денпасар'], LON: ['伦敦', '倫敦', 'ロンドン', '런던', 'Лондон', 'لندن', 'लंदन', 'Λονδίνο', 'לונדון', 'ลอนดอน'],
    PAR: ['巴黎', 'パリ', '파리', 'Париж', 'باريس', 'Παρίσι', 'פריז', 'ปารีส'], ROM: ['罗马', '羅馬', 'ローマ', '로마', 'Рим', 'روما', 'Ρώμη', 'רומא'],
    MIL: ['米兰', '米蘭', 'ミラノ', '밀라노', 'Милан', 'ميلانو'], MAD: ['马德里', '馬德里', 'マドリード', '마드리드', 'Мадрид', 'مدريد'],
    BCN: ['巴塞罗那', '巴塞隆納', 'バルセロナ', '바르셀로나', 'Барселона', 'برشلونة'], FRA: ['法兰克福', '法蘭克福', 'フランクフルト', '프랑크푸르트', 'Франкфурт', 'فرانكفورت'],
    MUC: ['慕尼黑', 'ミュンヘン', '뮌헨', 'Мюнхен', 'ميونخ'], BER: ['柏林', 'ベルリン', '베를린', 'Берлин', 'برلين'], AMS: ['阿姆斯特丹', 'アムステルダム', '암스테르담', 'Амстердам', 'أمستردام'],
    VIE: ['维也纳', '維也納', 'ウィーン', '빈', 'Вена', 'فيينا'], ZRH: ['苏黎世', '蘇黎世', 'チューリッヒ', '취리히', 'Цюрих', 'زيورخ'], PRG: ['布拉格', 'プラハ', '프라하', 'Прага'],
    IST: ['伊斯坦布尔', '伊斯坦堡', 'イスタンブール', '이스탄불', 'Стамбул', 'إسطنبول', 'اسطنبول', 'Κωνσταντινούπολη'], HEL: ['赫尔辛基', 'ヘルシンキ', '헬싱키', 'Хельсинки'],
    NYC: ['纽约', '紐約', 'ニューヨーク', '뉴욕', 'Нью-Йорк', 'نيويورك', 'न्यूयॉर्क', 'Νέα Υόρκη', 'ניו יורק', 'นิวยอร์ก'],
    LAX: ['洛杉矶', '洛杉磯', 'ロサンゼルス', '로스앤젤레스', 'Лос-Анджелес', 'لوس أنجلوس'], SFO: ['旧金山', '舊金山', 'サンフランシスコ', '샌프란시스코', 'Сан-Франциско'],
    CHI: ['芝加哥', 'シカゴ', '시카고', 'Чикаго'], WAS: ['华盛顿', '華盛頓', 'ワシントン', '워싱턴', 'Вашингтон', 'واشنطن'], HNL: ['檀香山', 'ホノルル', '호놀룰루'],
    YVR: ['温哥华', '溫哥華', 'バンクーバー', '밴쿠버', 'Ванкувер'], YTO: ['多伦多', '多倫多', 'トロント', '토론토', 'Торонто', 'تورونتو'],
    SYD: ['悉尼', '雪梨', 'シドニー', '시드니', 'Сидней', 'سيدني'], MEL: ['墨尔本', '墨爾本', 'メルボルン', '멜버른', 'Мельбурн'], AKL: ['奥克兰', '奧克蘭', 'オークランド', '오클랜드'],
};

/** Letters of any script other than Latin. Common covers letters shared by scripts, such as the ʻokina. */
const LOCAL_LETTER = /(?![\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}])\p{L}/u;

/** Whether the text has letters of a non-Latin script. */
export function hasLocalScript(text: string): boolean {
    return LOCAL_LETTER.test(text);
}

/**
 * Lowercases, and drops accents, Arabic and Hebrew vowel points, and punctuation. Marks
 * that spell a sound of their own, as in Hindi, Thai and Japanese, are kept.
 */
export function normalizeLocal(text: string): string {
    return text
        .normalize('NFKC')
        .toLowerCase()
        .normalize('NFD')
        // Invisible characters, such as the joiners in Persian, are not word breaks.
        .replace(/\p{Cf}/gu, '')
        .replace(/[\u0300-\u036f\u0591-\u05c7\u0640\u064b-\u065f\u0670]/g, '')
        .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
        .trim();
}

/**
 * Number of characters in normalized text, counting a letter with its accents and vowel marks
 * as one. Tibetan subjoined consonants (U+0F8D to U+0FBC) are marks too, but count as letters.
 */
export function localLength(normalized: string): number {
    return [...normalized.normalize('NFC').replace(/[^\P{M}\u0f8d-\u0fbc]/gu, '')].length;
}

let cityCodes: Map<string, string[]> | null = null;

/** Normalized local city names with the codes from CITY_NAMES. */
export function localCityCodes(): Map<string, string[]> {
    if (!cityCodes) {
        cityCodes = new Map();
        for (const [code, names] of Object.entries(CITY_NAMES)) {
            for (const name of names) {
                const key = normalizeLocal(name);
                const codes = cityCodes.get(key);
                if (!codes) cityCodes.set(key, [code]);
                else if (!codes.includes(code)) codes.push(code);
            }
        }
    }
    return cityCodes;
}

let namesByCode: Map<string, string[]> | null = null;

/** Normalized local airport names by IATA code, or ICAO code for airports without one. */
export function localAirportNames(): Map<string, string[]> {
    if (!namesByCode) {
        namesByCode = new Map(Object.entries(airportNames as Record<string, string[]>)
            .map(([code, names]) => [code, names.map(normalizeLocal)]));
    }
    return namesByCode;
}
