/**
 * One-time bulk test-data loader -- CRE_Construction_Drawdown, chunk part4 (5 spreads x 3 draws).
 * NOT idempotent. Periods are sequential construction draws, not calendar years.
 * Run: sf apex run --file scripts/apex/loadCreConstructionSpreadTestData_part4.apex --target-org my-org
 */
// Shared parse helpers -- decode one "CODE:VAL,CODE:VAL,..." period string into Financial_Line_Value__c rows for a given period Id.
Map<String, Decimal> parsePeriodCodes(String periodStr) {
    Map<String, Decimal> result = new Map<String, Decimal>();
    for (String pair : periodStr.split(',')) {
        if (String.isBlank(pair)) continue;
        List<String> kv = pair.split(':', 2);
        String code = kv[0];
        Decimal val = (kv.size() > 1 && String.isNotBlank(kv[1])) ? Decimal.valueOf(kv[1]) : null;
        result.put(code, val);
    }
    return result;
}


List<String> SUBJECT_DATA = new List<String>{
    'Crestview - Under Construction|Crestview - Under Construction - Construction Drawdown|HC_SITE:549251.66,HC_CONC:457709.72,HC_MASON:366167.77,HC_MEP:329551.0,HC_FIN:0.0,SC_ARCH:109850.33,SC_PERMIT:36616.78,SC_LEGAL:27462.58,SC_DEV:18308.39,RES_HARD:73233.55,RES_SOFT:27462.58,RES_INT:14646.71,RETAIN_RATE:0.1,HC_TOTAL:1702680.15,SC_TOTAL:192238.08,RES_TOTAL:115342.85,TOTAL_COST:2010261.08,RETAIN_HOLD:201026.11,NET_DRAW:1809234.97,CUMUL_DRAW:1809234.97;HC_SITE:71199.29,HC_CONC:355996.45,HC_MASON:284797.16,HC_MEP:256317.44,HC_FIN:170878.29,SC_ARCH:14239.86,SC_PERMIT:0.0,SC_LEGAL:21359.79,SC_DEV:14239.86,RES_HARD:56959.43,RES_SOFT:21359.79,RES_INT:11391.89,RETAIN_RATE:0.1,HC_TOTAL:1139188.63,SC_TOTAL:49839.5,RES_TOTAL:89711.1,TOTAL_COST:1278739.24,RETAIN_HOLD:127873.92,NET_DRAW:1150865.31,CUMUL_DRAW:2960100.28;HC_SITE:40685.31,HC_CONC:203426.54,HC_MASON:162741.23,HC_MEP:146467.11,HC_FIN:97644.74,SC_ARCH:8137.06,SC_PERMIT:0.0,SC_LEGAL:12205.59,SC_DEV:8137.06,RES_HARD:32548.25,RES_SOFT:12205.59,RES_INT:6509.65,RETAIN_RATE:0.1,HC_TOTAL:650964.93,SC_TOTAL:28479.72,RES_TOTAL:51263.49,TOTAL_COST:730708.13,RETAIN_HOLD:73070.81,NET_DRAW:657637.32,CUMUL_DRAW:3617737.6',
    'Bayshore - Under Construction|Bayshore - Under Construction - Construction Drawdown|HC_SITE:631639.41,HC_CONC:526366.17,HC_MASON:421092.94,HC_MEP:378983.65,HC_FIN:0.0,SC_ARCH:126327.88,SC_PERMIT:42109.29,SC_LEGAL:31581.97,SC_DEV:21054.65,RES_HARD:84218.59,RES_SOFT:31581.97,RES_INT:16843.72,RETAIN_RATE:0.1,HC_TOTAL:1958082.17,SC_TOTAL:221073.79,RES_TOTAL:132644.28,TOTAL_COST:2311800.24,RETAIN_HOLD:231180.02,NET_DRAW:2080620.21,CUMUL_DRAW:2080620.21;HC_SITE:81879.18,HC_CONC:409395.91,HC_MASON:327516.73,HC_MEP:294765.06,HC_FIN:196510.04,SC_ARCH:16375.84,SC_PERMIT:0.0,SC_LEGAL:24563.75,SC_DEV:16375.84,RES_HARD:65503.35,RES_SOFT:24563.75,RES_INT:13100.67,RETAIN_RATE:0.1,HC_TOTAL:1310066.92,SC_TOTAL:57315.43,RES_TOTAL:103167.77,TOTAL_COST:1470550.12,RETAIN_HOLD:147055.01,NET_DRAW:1323495.11,CUMUL_DRAW:3404115.32;HC_SITE:46788.1,HC_CONC:233940.52,HC_MASON:187152.42,HC_MEP:168437.18,HC_FIN:112291.45,SC_ARCH:9357.62,SC_PERMIT:0.0,SC_LEGAL:14036.43,SC_DEV:9357.62,RES_HARD:37430.48,RES_SOFT:14036.43,RES_INT:7486.1,RETAIN_RATE:0.1,HC_TOTAL:748609.67,SC_TOTAL:32751.67,RES_TOTAL:58953.01,TOTAL_COST:840314.35,RETAIN_HOLD:84031.44,NET_DRAW:756282.92,CUMUL_DRAW:4160398.24',
    'Northpoint - Under Construction|Northpoint - Under Construction - Construction Drawdown|HC_SITE:726385.32,HC_CONC:605321.1,HC_MASON:484256.88,HC_MEP:435831.19,HC_FIN:0.0,SC_ARCH:145277.06,SC_PERMIT:48425.69,SC_LEGAL:36319.27,SC_DEV:24212.84,RES_HARD:96851.38,RES_SOFT:36319.27,RES_INT:19370.28,RETAIN_RATE:0.1,HC_TOTAL:2251794.49,SC_TOTAL:254234.86,RES_TOTAL:152540.92,TOTAL_COST:2658570.27,RETAIN_HOLD:265857.03,NET_DRAW:2392713.25,CUMUL_DRAW:2392713.25;HC_SITE:94161.06,HC_CONC:470805.3,HC_MASON:376644.24,HC_MEP:338979.82,HC_FIN:225986.54,SC_ARCH:18832.21,SC_PERMIT:0.0,SC_LEGAL:28248.32,SC_DEV:18832.21,RES_HARD:75328.85,RES_SOFT:28248.32,RES_INT:15065.77,RETAIN_RATE:0.1,HC_TOTAL:1506576.96,SC_TOTAL:65912.74,RES_TOTAL:118642.94,TOTAL_COST:1691132.64,RETAIN_HOLD:169113.26,NET_DRAW:1522019.37,CUMUL_DRAW:3914732.62;HC_SITE:53806.32,HC_CONC:269031.6,HC_MASON:215225.28,HC_MEP:193702.75,HC_FIN:129135.17,SC_ARCH:10761.26,SC_PERMIT:0.0,SC_LEGAL:16141.9,SC_DEV:10761.26,RES_HARD:43045.06,RES_SOFT:16141.9,RES_INT:8609.01,RETAIN_RATE:0.1,HC_TOTAL:860901.12,SC_TOTAL:37664.42,RES_TOTAL:67795.96,TOTAL_COST:966361.51,RETAIN_HOLD:96636.15,NET_DRAW:869725.36,CUMUL_DRAW:4784457.98',
    'Silverbrook - Under Construction|Silverbrook - Under Construction - Construction Drawdown|HC_SITE:835343.12,HC_CONC:696119.27,HC_MASON:556895.41,HC_MEP:501205.87,HC_FIN:0.0,SC_ARCH:167068.62,SC_PERMIT:55689.54,SC_LEGAL:41767.16,SC_DEV:27844.77,RES_HARD:111379.08,RES_SOFT:41767.16,RES_INT:22275.82,RETAIN_RATE:0.1,HC_TOTAL:2589563.67,SC_TOTAL:292370.09,RES_TOTAL:175422.05,TOTAL_COST:3057355.81,RETAIN_HOLD:305735.58,NET_DRAW:2751620.23,CUMUL_DRAW:2751620.23;HC_SITE:108285.22,HC_CONC:541426.1,HC_MASON:433140.88,HC_MEP:389826.79,HC_FIN:259884.53,SC_ARCH:21657.04,SC_PERMIT:0.0,SC_LEGAL:32485.57,SC_DEV:21657.04,RES_HARD:86628.18,RES_SOFT:32485.57,RES_INT:17325.64,RETAIN_RATE:0.1,HC_TOTAL:1732563.5,SC_TOTAL:75799.65,RES_TOTAL:136439.38,TOTAL_COST:1944802.53,RETAIN_HOLD:194480.25,NET_DRAW:1750322.28,CUMUL_DRAW:4501942.51;HC_SITE:61877.27,HC_CONC:309386.34,HC_MASON:247509.07,HC_MEP:222758.16,HC_FIN:148505.44,SC_ARCH:12375.45,SC_PERMIT:0.0,SC_LEGAL:18563.18,SC_DEV:12375.45,RES_HARD:49501.81,RES_SOFT:18563.18,RES_INT:9900.36,RETAIN_RATE:0.1,HC_TOTAL:990036.29,SC_TOTAL:43314.09,RES_TOTAL:77965.36,TOTAL_COST:1111315.73,RETAIN_HOLD:111131.57,NET_DRAW:1000184.16,CUMUL_DRAW:5502126.67',
    'Eastgate - Under Construction|Eastgate - Under Construction - Construction Drawdown|HC_SITE:960644.59,HC_CONC:800537.16,HC_MASON:640429.72,HC_MEP:576386.75,HC_FIN:0.0,SC_ARCH:192128.92,SC_PERMIT:64042.97,SC_LEGAL:48032.23,SC_DEV:32021.49,RES_HARD:128085.94,RES_SOFT:48032.23,RES_INT:25617.19,RETAIN_RATE:0.1,HC_TOTAL:2977998.22,SC_TOTAL:336225.61,RES_TOTAL:201735.36,TOTAL_COST:3515959.19,RETAIN_HOLD:351595.92,NET_DRAW:3164363.27,CUMUL_DRAW:3164363.27;HC_SITE:124528.0,HC_CONC:622640.01,HC_MASON:498112.01,HC_MEP:448300.81,HC_FIN:298867.2,SC_ARCH:24905.6,SC_PERMIT:0.0,SC_LEGAL:37358.4,SC_DEV:24905.6,RES_HARD:99622.4,RES_SOFT:37358.4,RES_INT:19924.48,RETAIN_RATE:0.1,HC_TOTAL:1992448.03,SC_TOTAL:87169.6,RES_TOTAL:156905.28,TOTAL_COST:2236522.91,RETAIN_HOLD:223652.29,NET_DRAW:2012870.62,CUMUL_DRAW:5177233.89;HC_SITE:71158.86,HC_CONC:355794.29,HC_MASON:284635.43,HC_MEP:256171.89,HC_FIN:170781.26,SC_ARCH:14231.77,SC_PERMIT:0.0,SC_LEGAL:21347.66,SC_DEV:14231.77,RES_HARD:56927.09,RES_SOFT:21347.66,RES_INT:11385.42,RETAIN_RATE:0.1,HC_TOTAL:1138541.73,SC_TOTAL:49811.2,RES_TOTAL:89660.16,TOTAL_COST:1278013.09,RETAIN_HOLD:127801.31,NET_DRAW:1150211.78,CUMUL_DRAW:6327445.67'
};

List<Schema.Location> locationsToInsert = new List<Schema.Location>();
List<String> labels = new List<String>();
List<List<String>> periodStrsPerSubject = new List<List<String>>();
for (String line : SUBJECT_DATA) {
    List<String> parts = line.split('\\|', 3);
    locationsToInsert.add(new Schema.Location(Name = parts[0]));
    labels.add(parts[1]);
    periodStrsPerSubject.add(parts[2].split(';'));
}
insert locationsToInsert;
System.debug('Inserted ' + locationsToInsert.size() + ' CRE Construction locations.');

List<Financial_Spread__c> spreadsToInsert = new List<Financial_Spread__c>();
for (Integer i = 0; i < locationsToInsert.size(); i++) {
    spreadsToInsert.add(new Financial_Spread__c(Location__c = locationsToInsert[i].Id, Spread_Label__c = labels[i], Statement_Category__c = 'CRE_Construction_Drawdown', Status__c = 'Draft'));
}
insert spreadsToInsert;
System.debug('Inserted ' + spreadsToInsert.size() + ' CRE Construction spreads.');

List<String> periodLabels = new List<String>{'Draw #1', 'Draw #2', 'Draw #3'};
List<Date> periodDates = new List<Date>{Date.valueOf('2026-02-15'), Date.valueOf('2026-05-15'), Date.valueOf('2026-08-15')};
List<Financial_Period__c> periodsToInsert = new List<Financial_Period__c>();
for (Integer s = 0; s < spreadsToInsert.size(); s++) {
    for (Integer p = 0; p < 3; p++) {
        periodsToInsert.add(new Financial_Period__c(Financial_Spread__c = spreadsToInsert[s].Id, Period_Label__c = periodLabels[p], Period_End_Date__c = periodDates[p], Period_Type__c = 'Historical', Sequence__c = p + 1, Scenario__c = 'Base'));
    }
}
insert periodsToInsert;
System.debug('Inserted ' + periodsToInsert.size() + ' CRE Construction periods.');

List<Financial_Line_Value__c> valuesToInsert = new List<Financial_Line_Value__c>();
for (Integer s = 0; s < periodStrsPerSubject.size(); s++) {
    for (Integer p = 0; p < 3; p++) {
        Id periodId = periodsToInsert[s * 3 + p].Id;
        Map<String, Decimal> codes = parsePeriodCodes(periodStrsPerSubject[s][p]);
        for (String code : codes.keySet()) {
            valuesToInsert.add(new Financial_Line_Value__c(Financial_Period__c = periodId, Line_Item_Code__c = code, Value__c = codes.get(code)));
        }
    }
}
insert valuesToInsert;  // well under Apex's 10,000-row-per-DML-statement limit for every category at this scale
System.debug('Inserted ' + valuesToInsert.size() + ' CRE Construction line values.');

List<Financial_Line_Value__c> checkRows = [SELECT Line_Item_Code__c, Value__c FROM Financial_Line_Value__c WHERE Financial_Period__c = :periodsToInsert[2].Id AND Line_Item_Code__c IN ('TOTAL_COST','RETAIN_HOLD','NET_DRAW','CUMUL_DRAW')];
for (Financial_Line_Value__c r : checkRows) { System.debug('CHECK ' + r.Line_Item_Code__c + ' = ' + r.Value__c); }