/**
 * One-time bulk test-data loader -- CRE_Construction_Drawdown, chunk part3 (5 spreads x 3 draws).
 * NOT idempotent. Periods are sequential construction draws, not calendar years.
 * Run: sf apex run --file scripts/apex/loadCreConstructionSpreadTestData_part3.apex --target-org my-org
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
    'Parkside - Under Construction|Parkside - Under Construction - Construction Drawdown|HC_SITE:273075.15,HC_CONC:227562.62,HC_MASON:182050.1,HC_MEP:163845.09,HC_FIN:0.0,SC_ARCH:54615.03,SC_PERMIT:18205.01,SC_LEGAL:13653.76,SC_DEV:9102.5,RES_HARD:36410.02,RES_SOFT:13653.76,RES_INT:7282.0,RETAIN_RATE:0.1,HC_TOTAL:846532.96,SC_TOTAL:95576.3,RES_TOTAL:57345.78,TOTAL_COST:999455.04,RETAIN_HOLD:99945.5,NET_DRAW:899509.53,CUMUL_DRAW:899509.53;HC_SITE:35398.63,HC_CONC:176993.15,HC_MASON:141594.52,HC_MEP:127435.07,HC_FIN:84956.71,SC_ARCH:7079.73,SC_PERMIT:0.0,SC_LEGAL:10619.59,SC_DEV:7079.73,RES_HARD:28318.9,RES_SOFT:10619.59,RES_INT:5663.78,RETAIN_RATE:0.1,HC_TOTAL:566378.08,SC_TOTAL:24779.04,RES_TOTAL:44602.27,TOTAL_COST:635759.4,RETAIN_HOLD:63575.94,NET_DRAW:572183.46,CUMUL_DRAW:1471692.99;HC_SITE:20227.79,HC_CONC:101138.94,HC_MASON:80911.15,HC_MEP:72820.04,HC_FIN:48546.69,SC_ARCH:4045.56,SC_PERMIT:0.0,SC_LEGAL:6068.34,SC_DEV:4045.56,RES_HARD:16182.23,RES_SOFT:6068.34,RES_INT:3236.45,RETAIN_RATE:0.1,HC_TOTAL:323644.62,SC_TOTAL:14159.45,RES_TOTAL:25487.01,TOTAL_COST:363291.08,RETAIN_HOLD:36329.11,NET_DRAW:326961.98,CUMUL_DRAW:1798654.97',
    'Ridgecrest - Under Construction|Ridgecrest - Under Construction - Construction Drawdown|HC_SITE:314036.42,HC_CONC:261697.02,HC_MASON:209357.61,HC_MEP:188421.85,HC_FIN:0.0,SC_ARCH:62807.28,SC_PERMIT:20935.76,SC_LEGAL:15701.82,SC_DEV:10467.88,RES_HARD:41871.52,RES_SOFT:15701.82,RES_INT:8374.3,RETAIN_RATE:0.1,HC_TOTAL:973512.9,SC_TOTAL:109912.75,RES_TOTAL:65947.65,TOTAL_COST:1149373.29,RETAIN_HOLD:114937.33,NET_DRAW:1034435.96,CUMUL_DRAW:1034435.96;HC_SITE:40708.42,HC_CONC:203542.12,HC_MASON:162833.7,HC_MEP:146550.33,HC_FIN:97700.22,SC_ARCH:8141.68,SC_PERMIT:0.0,SC_LEGAL:12212.53,SC_DEV:8141.68,RES_HARD:32566.74,RES_SOFT:12212.53,RES_INT:6513.35,RETAIN_RATE:0.1,HC_TOTAL:651334.8,SC_TOTAL:28495.9,RES_TOTAL:51292.62,TOTAL_COST:731123.31,RETAIN_HOLD:73112.33,NET_DRAW:658010.98,CUMUL_DRAW:1692446.94;HC_SITE:23261.96,HC_CONC:116309.78,HC_MASON:93047.83,HC_MEP:83743.05,HC_FIN:55828.7,SC_ARCH:4652.39,SC_PERMIT:0.0,SC_LEGAL:6978.59,SC_DEV:4652.39,RES_HARD:18609.57,RES_SOFT:6978.59,RES_INT:3721.91,RETAIN_RATE:0.1,HC_TOTAL:372191.31,SC_TOTAL:16283.37,RES_TOTAL:29310.07,TOTAL_COST:417784.75,RETAIN_HOLD:41778.47,NET_DRAW:376006.27,CUMUL_DRAW:2068453.21',
    'Fairhaven - Under Construction|Fairhaven - Under Construction - Construction Drawdown|HC_SITE:361141.88,HC_CONC:300951.57,HC_MASON:240761.25,HC_MEP:216685.13,HC_FIN:0.0,SC_ARCH:72228.38,SC_PERMIT:24076.13,SC_LEGAL:18057.09,SC_DEV:12038.06,RES_HARD:48152.25,RES_SOFT:18057.09,RES_INT:9630.45,RETAIN_RATE:0.1,HC_TOTAL:1119539.83,SC_TOTAL:126399.66,RES_TOTAL:75839.8,TOTAL_COST:1321779.29,RETAIN_HOLD:132177.93,NET_DRAW:1189601.36,CUMUL_DRAW:1189601.36;HC_SITE:46814.69,HC_CONC:234073.44,HC_MASON:187258.75,HC_MEP:168532.88,HC_FIN:112355.25,SC_ARCH:9362.94,SC_PERMIT:0.0,SC_LEGAL:14044.41,SC_DEV:9362.94,RES_HARD:37451.75,RES_SOFT:14044.41,RES_INT:7490.35,RETAIN_RATE:0.1,HC_TOTAL:749035.01,SC_TOTAL:32770.28,RES_TOTAL:58986.51,TOTAL_COST:840791.8,RETAIN_HOLD:84079.18,NET_DRAW:756712.62,CUMUL_DRAW:1946313.98;HC_SITE:26751.25,HC_CONC:133756.25,HC_MASON:107005.0,HC_MEP:96304.5,HC_FIN:64203.0,SC_ARCH:5350.25,SC_PERMIT:0.0,SC_LEGAL:8025.38,SC_DEV:5350.25,RES_HARD:21401.0,RES_SOFT:8025.38,RES_INT:4280.2,RETAIN_RATE:0.1,HC_TOTAL:428020.01,SC_TOTAL:18725.88,RES_TOTAL:33706.58,TOTAL_COST:480452.46,RETAIN_HOLD:48045.25,NET_DRAW:432407.21,CUMUL_DRAW:2378721.2',
    'Millstone - Under Construction|Millstone - Under Construction - Construction Drawdown|HC_SITE:415313.16,HC_CONC:346094.3,HC_MASON:276875.44,HC_MEP:249187.9,HC_FIN:0.0,SC_ARCH:83062.63,SC_PERMIT:27687.54,SC_LEGAL:20765.66,SC_DEV:13843.77,RES_HARD:55375.09,RES_SOFT:20765.66,RES_INT:11075.02,RETAIN_RATE:0.1,HC_TOTAL:1287470.81,SC_TOTAL:145359.61,RES_TOTAL:87215.76,TOTAL_COST:1520046.18,RETAIN_HOLD:152004.62,NET_DRAW:1368041.56,CUMUL_DRAW:1368041.56;HC_SITE:53836.89,HC_CONC:269184.46,HC_MASON:215347.57,HC_MEP:193812.81,HC_FIN:129208.54,SC_ARCH:10767.38,SC_PERMIT:0.0,SC_LEGAL:16151.07,SC_DEV:10767.38,RES_HARD:43069.51,RES_SOFT:16151.07,RES_INT:8613.9,RETAIN_RATE:0.1,HC_TOTAL:861390.27,SC_TOTAL:37685.82,RES_TOTAL:67834.48,TOTAL_COST:966910.57,RETAIN_HOLD:96691.06,NET_DRAW:870219.52,CUMUL_DRAW:2238261.08;HC_SITE:30763.94,HC_CONC:153819.69,HC_MASON:123055.75,HC_MEP:110750.18,HC_FIN:73833.45,SC_ARCH:6152.79,SC_PERMIT:0.0,SC_LEGAL:9229.18,SC_DEV:6152.79,RES_HARD:24611.15,RES_SOFT:9229.18,RES_INT:4922.23,RETAIN_RATE:0.1,HC_TOTAL:492223.01,SC_TOTAL:21534.76,RES_TOTAL:38762.56,TOTAL_COST:552520.33,RETAIN_HOLD:55252.03,NET_DRAW:497268.3,CUMUL_DRAW:2735529.38',
    'Ashbrook - Under Construction|Ashbrook - Under Construction - Construction Drawdown|HC_SITE:477610.14,HC_CONC:398008.45,HC_MASON:318406.76,HC_MEP:286566.08,HC_FIN:0.0,SC_ARCH:95522.03,SC_PERMIT:31840.68,SC_LEGAL:23880.51,SC_DEV:15920.34,RES_HARD:63681.35,RES_SOFT:23880.51,RES_INT:12736.27,RETAIN_RATE:0.1,HC_TOTAL:1480591.43,SC_TOTAL:167163.55,RES_TOTAL:100298.13,TOTAL_COST:1748053.11,RETAIN_HOLD:174805.31,NET_DRAW:1573247.8,CUMUL_DRAW:1573247.8;HC_SITE:61912.43,HC_CONC:309562.13,HC_MASON:247649.7,HC_MEP:222884.73,HC_FIN:148589.82,SC_ARCH:12382.49,SC_PERMIT:0.0,SC_LEGAL:18573.73,SC_DEV:12382.49,RES_HARD:49529.94,RES_SOFT:18573.73,RES_INT:9905.99,RETAIN_RATE:0.1,HC_TOTAL:990598.81,SC_TOTAL:43338.7,RES_TOTAL:78009.66,TOTAL_COST:1111947.16,RETAIN_HOLD:111194.72,NET_DRAW:1000752.44,CUMUL_DRAW:2574000.24;HC_SITE:35378.53,HC_CONC:176892.64,HC_MASON:141514.12,HC_MEP:127362.7,HC_FIN:84908.47,SC_ARCH:7075.71,SC_PERMIT:0.0,SC_LEGAL:10613.56,SC_DEV:7075.71,RES_HARD:28302.82,RES_SOFT:10613.56,RES_INT:5660.56,RETAIN_RATE:0.1,HC_TOTAL:566056.46,SC_TOTAL:24764.97,RES_TOTAL:44576.95,TOTAL_COST:635398.38,RETAIN_HOLD:63539.84,NET_DRAW:571858.54,CUMUL_DRAW:3145858.78'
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