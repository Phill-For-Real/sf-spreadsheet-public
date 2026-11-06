/**
 * One-time bulk test-data loader -- CRE_Construction_Drawdown, chunk part2 (5 spreads x 3 draws).
 * NOT idempotent. Periods are sequential construction draws, not calendar years.
 * Run: sf apex run --file scripts/apex/loadCreConstructionSpreadTestData_part2.apex --target-org my-org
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
    'Stonegate - Under Construction|Stonegate - Under Construction - Construction Drawdown|HC_SITE:135766.61,HC_CONC:113138.84,HC_MASON:90511.07,HC_MEP:81459.97,HC_FIN:0.0,SC_ARCH:27153.32,SC_PERMIT:9051.11,SC_LEGAL:6788.33,SC_DEV:4525.55,RES_HARD:18102.21,RES_SOFT:6788.33,RES_INT:3620.44,RETAIN_RATE:0.1,HC_TOTAL:420876.49,SC_TOTAL:47518.31,RES_TOTAL:28510.99,TOTAL_COST:496905.79,RETAIN_HOLD:49690.58,NET_DRAW:447215.21,CUMUL_DRAW:447215.21;HC_SITE:17599.38,HC_CONC:87996.88,HC_MASON:70397.5,HC_MEP:63357.75,HC_FIN:42238.5,SC_ARCH:3519.88,SC_PERMIT:0.0,SC_LEGAL:5279.81,SC_DEV:3519.88,RES_HARD:14079.5,RES_SOFT:5279.81,RES_INT:2815.9,RETAIN_RATE:0.1,HC_TOTAL:281590.01,SC_TOTAL:12319.56,RES_TOTAL:22175.21,TOTAL_COST:316084.78,RETAIN_HOLD:31608.48,NET_DRAW:284476.3,CUMUL_DRAW:731691.52;HC_SITE:10056.79,HC_CONC:50283.93,HC_MASON:40227.14,HC_MEP:36204.43,HC_FIN:24136.29,SC_ARCH:2011.36,SC_PERMIT:0.0,SC_LEGAL:3017.04,SC_DEV:2011.36,RES_HARD:8045.43,RES_SOFT:3017.04,RES_INT:1609.09,RETAIN_RATE:0.1,HC_TOTAL:160908.58,SC_TOTAL:7039.75,RES_TOTAL:12671.55,TOTAL_COST:180619.88,RETAIN_HOLD:18061.99,NET_DRAW:162557.89,CUMUL_DRAW:894249.41',
    'Lakeview - Under Construction|Lakeview - Under Construction - Construction Drawdown|HC_SITE:156131.6,HC_CONC:130109.67,HC_MASON:104087.73,HC_MEP:93678.96,HC_FIN:0.0,SC_ARCH:31226.32,SC_PERMIT:10408.77,SC_LEGAL:7806.58,SC_DEV:5204.39,RES_HARD:20817.55,RES_SOFT:7806.58,RES_INT:4163.51,RETAIN_RATE:0.1,HC_TOTAL:484007.97,SC_TOTAL:54646.06,RES_TOTAL:32787.64,TOTAL_COST:571441.66,RETAIN_HOLD:57144.17,NET_DRAW:514297.5,CUMUL_DRAW:514297.5;HC_SITE:20239.28,HC_CONC:101196.41,HC_MASON:80957.13,HC_MEP:72861.41,HC_FIN:48574.28,SC_ARCH:4047.86,SC_PERMIT:0.0,SC_LEGAL:6071.78,SC_DEV:4047.86,RES_HARD:16191.43,RES_SOFT:6071.78,RES_INT:3238.29,RETAIN_RATE:0.1,HC_TOTAL:323828.51,SC_TOTAL:14167.5,RES_TOTAL:25501.49,TOTAL_COST:363497.5,RETAIN_HOLD:36349.75,NET_DRAW:327147.75,CUMUL_DRAW:841445.25;HC_SITE:11565.3,HC_CONC:57826.52,HC_MASON:46261.22,HC_MEP:41635.09,HC_FIN:27756.73,SC_ARCH:2313.06,SC_PERMIT:0.0,SC_LEGAL:3469.59,SC_DEV:2313.06,RES_HARD:9252.24,RES_SOFT:3469.59,RES_INT:1850.45,RETAIN_RATE:0.1,HC_TOTAL:185044.86,SC_TOTAL:8095.71,RES_TOTAL:14572.28,TOTAL_COST:207712.86,RETAIN_HOLD:20771.29,NET_DRAW:186941.57,CUMUL_DRAW:1028386.82',
    'Hillside - Under Construction|Hillside - Under Construction - Construction Drawdown|HC_SITE:179551.34,HC_CONC:149626.12,HC_MASON:119700.89,HC_MEP:107730.81,HC_FIN:0.0,SC_ARCH:35910.27,SC_PERMIT:11970.09,SC_LEGAL:8977.57,SC_DEV:5985.04,RES_HARD:23940.18,RES_SOFT:8977.57,RES_INT:4788.04,RETAIN_RATE:0.1,HC_TOTAL:556609.16,SC_TOTAL:62842.97,RES_TOTAL:37705.78,TOTAL_COST:657157.91,RETAIN_HOLD:65715.79,NET_DRAW:591442.12,CUMUL_DRAW:591442.12;HC_SITE:23275.17,HC_CONC:116375.87,HC_MASON:93100.7,HC_MEP:83790.63,HC_FIN:55860.42,SC_ARCH:4655.03,SC_PERMIT:0.0,SC_LEGAL:6982.55,SC_DEV:4655.03,RES_HARD:18620.14,RES_SOFT:6982.55,RES_INT:3724.03,RETAIN_RATE:0.1,HC_TOTAL:372402.78,SC_TOTAL:16292.62,RES_TOTAL:29326.72,TOTAL_COST:418022.12,RETAIN_HOLD:41802.21,NET_DRAW:376219.91,CUMUL_DRAW:967662.03;HC_SITE:13300.1,HC_CONC:66500.5,HC_MASON:53200.4,HC_MEP:47880.36,HC_FIN:31920.24,SC_ARCH:2660.02,SC_PERMIT:0.0,SC_LEGAL:3990.03,SC_DEV:2660.02,RES_HARD:10640.08,RES_SOFT:3990.03,RES_INT:2128.02,RETAIN_RATE:0.1,HC_TOTAL:212801.59,SC_TOTAL:9310.07,RES_TOTAL:16758.13,TOTAL_COST:238869.79,RETAIN_HOLD:23886.98,NET_DRAW:214982.81,CUMUL_DRAW:1182644.84',
    'Brookfield - Under Construction|Brookfield - Under Construction - Construction Drawdown|HC_SITE:206484.04,HC_CONC:172070.04,HC_MASON:137656.03,HC_MEP:123890.43,HC_FIN:0.0,SC_ARCH:41296.81,SC_PERMIT:13765.6,SC_LEGAL:10324.2,SC_DEV:6882.8,RES_HARD:27531.21,RES_SOFT:10324.2,RES_INT:5506.24,RETAIN_RATE:0.1,HC_TOTAL:640100.53,SC_TOTAL:72269.42,RES_TOTAL:43361.65,TOTAL_COST:755731.6,RETAIN_HOLD:75573.16,NET_DRAW:680158.44,CUMUL_DRAW:680158.44;HC_SITE:26766.45,HC_CONC:133832.25,HC_MASON:107065.8,HC_MEP:96359.22,HC_FIN:64239.48,SC_ARCH:5353.29,SC_PERMIT:0.0,SC_LEGAL:8029.94,SC_DEV:5353.29,RES_HARD:21413.16,RES_SOFT:8029.94,RES_INT:4282.63,RETAIN_RATE:0.1,HC_TOTAL:428263.2,SC_TOTAL:18736.52,RES_TOTAL:33725.73,TOTAL_COST:480725.44,RETAIN_HOLD:48072.54,NET_DRAW:432652.9,CUMUL_DRAW:1112811.34;HC_SITE:15295.11,HC_CONC:76475.57,HC_MASON:61180.46,HC_MEP:55062.41,HC_FIN:36708.27,SC_ARCH:3059.02,SC_PERMIT:0.0,SC_LEGAL:4588.53,SC_DEV:3059.02,RES_HARD:12236.09,RES_SOFT:4588.53,RES_INT:2447.22,RETAIN_RATE:0.1,HC_TOTAL:244721.83,SC_TOTAL:10706.58,RES_TOTAL:19271.84,TOTAL_COST:274700.25,RETAIN_HOLD:27470.03,NET_DRAW:247230.23,CUMUL_DRAW:1360041.56',
    'Meadowview - Under Construction|Meadowview - Under Construction - Construction Drawdown|HC_SITE:237456.65,HC_CONC:197880.54,HC_MASON:158304.43,HC_MEP:142473.99,HC_FIN:0.0,SC_ARCH:47491.33,SC_PERMIT:15830.44,SC_LEGAL:11872.83,SC_DEV:7915.22,RES_HARD:31660.89,RES_SOFT:11872.83,RES_INT:6332.18,RETAIN_RATE:0.1,HC_TOTAL:736115.61,SC_TOTAL:83109.83,RES_TOTAL:49865.9,TOTAL_COST:869091.34,RETAIN_HOLD:86909.13,NET_DRAW:782182.2,CUMUL_DRAW:782182.2;HC_SITE:30781.42,HC_CONC:153907.09,HC_MASON:123125.67,HC_MEP:110813.1,HC_FIN:73875.4,SC_ARCH:6156.28,SC_PERMIT:0.0,SC_LEGAL:9234.43,SC_DEV:6156.28,RES_HARD:24625.13,RES_SOFT:9234.43,RES_INT:4925.03,RETAIN_RATE:0.1,HC_TOTAL:492502.68,SC_TOTAL:21546.99,RES_TOTAL:38784.59,TOTAL_COST:552834.26,RETAIN_HOLD:55283.43,NET_DRAW:497550.83,CUMUL_DRAW:1279733.04;HC_SITE:17589.38,HC_CONC:87946.91,HC_MASON:70357.53,HC_MEP:63321.77,HC_FIN:42214.52,SC_ARCH:3517.88,SC_PERMIT:0.0,SC_LEGAL:5276.81,SC_DEV:3517.88,RES_HARD:14071.51,RES_SOFT:5276.81,RES_INT:2814.3,RETAIN_RATE:0.1,HC_TOTAL:281430.1,SC_TOTAL:12312.57,RES_TOTAL:22162.62,TOTAL_COST:315905.29,RETAIN_HOLD:31590.53,NET_DRAW:284314.76,CUMUL_DRAW:1564047.8'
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