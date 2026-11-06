/**
 * One-time bulk test-data loader -- CRE_Construction_Drawdown, chunk part1 (5 spreads x 3 draws).
 * NOT idempotent. Periods are sequential construction draws, not calendar years.
 * Run: sf apex run --file scripts/apex/loadCreConstructionSpreadTestData_part1.apex --target-org my-org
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
    'Oakwood - Under Construction|Oakwood - Under Construction - Construction Drawdown|HC_SITE:67500.0,HC_CONC:56250.0,HC_MASON:45000.0,HC_MEP:40500.0,HC_FIN:0.0,SC_ARCH:13500.0,SC_PERMIT:4500.0,SC_LEGAL:3375.0,SC_DEV:2250.0,RES_HARD:9000.0,RES_SOFT:3375.0,RES_INT:1800.0,RETAIN_RATE:0.1,HC_TOTAL:209250.0,SC_TOTAL:23625.0,RES_TOTAL:14175.0,TOTAL_COST:247050.0,RETAIN_HOLD:24705.0,NET_DRAW:222345.0,CUMUL_DRAW:222345.0;HC_SITE:8750.0,HC_CONC:43750.0,HC_MASON:35000.0,HC_MEP:31500.0,HC_FIN:21000.0,SC_ARCH:1750.0,SC_PERMIT:0.0,SC_LEGAL:2625.0,SC_DEV:1750.0,RES_HARD:7000.0,RES_SOFT:2625.0,RES_INT:1400.0,RETAIN_RATE:0.1,HC_TOTAL:140000.0,SC_TOTAL:6125.0,RES_TOTAL:11025.0,TOTAL_COST:157150.0,RETAIN_HOLD:15715.0,NET_DRAW:141435.0,CUMUL_DRAW:363780.0;HC_SITE:5000.0,HC_CONC:25000.0,HC_MASON:20000.0,HC_MEP:18000.0,HC_FIN:12000.0,SC_ARCH:1000.0,SC_PERMIT:0.0,SC_LEGAL:1500.0,SC_DEV:1000.0,RES_HARD:4000.0,RES_SOFT:1500.0,RES_INT:800.0,RETAIN_RATE:0.1,HC_TOTAL:80000.0,SC_TOTAL:3500.0,RES_TOTAL:6300.0,TOTAL_COST:89800.0,RETAIN_HOLD:8980.0,NET_DRAW:80820.0,CUMUL_DRAW:444600.0',
    'Riverside - Under Construction|Riverside - Under Construction - Construction Drawdown|HC_SITE:77625.0,HC_CONC:64687.5,HC_MASON:51750.0,HC_MEP:46575.0,HC_FIN:0.0,SC_ARCH:15525.0,SC_PERMIT:5175.0,SC_LEGAL:3881.25,SC_DEV:2587.5,RES_HARD:10350.0,RES_SOFT:3881.25,RES_INT:2070.0,RETAIN_RATE:0.1,HC_TOTAL:240637.5,SC_TOTAL:27168.75,RES_TOTAL:16301.25,TOTAL_COST:284107.5,RETAIN_HOLD:28410.75,NET_DRAW:255696.75,CUMUL_DRAW:255696.75;HC_SITE:10062.5,HC_CONC:50312.5,HC_MASON:40250.0,HC_MEP:36225.0,HC_FIN:24150.0,SC_ARCH:2012.5,SC_PERMIT:0.0,SC_LEGAL:3018.75,SC_DEV:2012.5,RES_HARD:8050.0,RES_SOFT:3018.75,RES_INT:1610.0,RETAIN_RATE:0.1,HC_TOTAL:161000.0,SC_TOTAL:7043.75,RES_TOTAL:12678.75,TOTAL_COST:180722.5,RETAIN_HOLD:18072.25,NET_DRAW:162650.25,CUMUL_DRAW:418347.0;HC_SITE:5750.0,HC_CONC:28750.0,HC_MASON:23000.0,HC_MEP:20700.0,HC_FIN:13800.0,SC_ARCH:1150.0,SC_PERMIT:0.0,SC_LEGAL:1725.0,SC_DEV:1150.0,RES_HARD:4600.0,RES_SOFT:1725.0,RES_INT:920.0,RETAIN_RATE:0.1,HC_TOTAL:92000.0,SC_TOTAL:4025.0,RES_TOTAL:7245.0,TOTAL_COST:103270.0,RETAIN_HOLD:10327.0,NET_DRAW:92943.0,CUMUL_DRAW:511290.0',
    'Summit Point - Under Construction|Summit Point - Under Construction - Construction Drawdown|HC_SITE:89268.75,HC_CONC:74390.63,HC_MASON:59512.5,HC_MEP:53561.25,HC_FIN:0.0,SC_ARCH:17853.75,SC_PERMIT:5951.25,SC_LEGAL:4463.44,SC_DEV:2975.63,RES_HARD:11902.5,RES_SOFT:4463.44,RES_INT:2380.5,RETAIN_RATE:0.1,HC_TOTAL:276733.13,SC_TOTAL:31244.06,RES_TOTAL:18746.44,TOTAL_COST:326723.63,RETAIN_HOLD:32672.36,NET_DRAW:294051.26,CUMUL_DRAW:294051.26;HC_SITE:11571.88,HC_CONC:57859.38,HC_MASON:46287.5,HC_MEP:41658.75,HC_FIN:27772.5,SC_ARCH:2314.38,SC_PERMIT:0.0,SC_LEGAL:3471.56,SC_DEV:2314.38,RES_HARD:9257.5,RES_SOFT:3471.56,RES_INT:1851.5,RETAIN_RATE:0.1,HC_TOTAL:185150.0,SC_TOTAL:8100.31,RES_TOTAL:14580.56,TOTAL_COST:207830.88,RETAIN_HOLD:20783.09,NET_DRAW:187047.79,CUMUL_DRAW:481099.05;HC_SITE:6612.5,HC_CONC:33062.5,HC_MASON:26450.0,HC_MEP:23805.0,HC_FIN:15870.0,SC_ARCH:1322.5,SC_PERMIT:0.0,SC_LEGAL:1983.75,SC_DEV:1322.5,RES_HARD:5290.0,RES_SOFT:1983.75,RES_INT:1058.0,RETAIN_RATE:0.1,HC_TOTAL:105800.0,SC_TOTAL:4628.75,RES_TOTAL:8331.75,TOTAL_COST:118760.5,RETAIN_HOLD:11876.05,NET_DRAW:106884.45,CUMUL_DRAW:587983.5',
    'Harbor Point - Under Construction|Harbor Point - Under Construction - Construction Drawdown|HC_SITE:102659.06,HC_CONC:85549.22,HC_MASON:68439.38,HC_MEP:61595.44,HC_FIN:0.0,SC_ARCH:20531.81,SC_PERMIT:6843.94,SC_LEGAL:5132.95,SC_DEV:3421.97,RES_HARD:13687.88,RES_SOFT:5132.95,RES_INT:2737.58,RETAIN_RATE:0.1,HC_TOTAL:318243.09,SC_TOTAL:35930.67,RES_TOTAL:21558.4,TOTAL_COST:375732.17,RETAIN_HOLD:37573.22,NET_DRAW:338158.95,CUMUL_DRAW:338158.95;HC_SITE:13307.66,HC_CONC:66538.28,HC_MASON:53230.63,HC_MEP:47907.56,HC_FIN:31938.38,SC_ARCH:2661.53,SC_PERMIT:0.0,SC_LEGAL:3992.3,SC_DEV:2661.53,RES_HARD:10646.13,RES_SOFT:3992.3,RES_INT:2129.23,RETAIN_RATE:0.1,HC_TOTAL:212922.5,SC_TOTAL:9315.36,RES_TOTAL:16767.65,TOTAL_COST:239005.51,RETAIN_HOLD:23900.55,NET_DRAW:215104.96,CUMUL_DRAW:553263.91;HC_SITE:7604.38,HC_CONC:38021.88,HC_MASON:30417.5,HC_MEP:27375.75,HC_FIN:18250.5,SC_ARCH:1520.88,SC_PERMIT:0.0,SC_LEGAL:2281.31,SC_DEV:1520.88,RES_HARD:6083.5,RES_SOFT:2281.31,RES_INT:1216.7,RETAIN_RATE:0.1,HC_TOTAL:121670.0,SC_TOTAL:5323.06,RES_TOTAL:9581.51,TOTAL_COST:136574.58,RETAIN_HOLD:13657.46,NET_DRAW:122917.12,CUMUL_DRAW:676181.03',
    'Cedar Ridge - Under Construction|Cedar Ridge - Under Construction - Construction Drawdown|HC_SITE:118057.92,HC_CONC:98381.6,HC_MASON:78705.28,HC_MEP:70834.75,HC_FIN:0.0,SC_ARCH:23611.58,SC_PERMIT:7870.53,SC_LEGAL:5902.9,SC_DEV:3935.26,RES_HARD:15741.06,RES_SOFT:5902.9,RES_INT:3148.21,RETAIN_RATE:0.1,HC_TOTAL:365979.56,SC_TOTAL:41320.27,RES_TOTAL:24792.16,TOTAL_COST:432091.99,RETAIN_HOLD:43209.2,NET_DRAW:388882.79,CUMUL_DRAW:388882.79;HC_SITE:15303.8,HC_CONC:76519.02,HC_MASON:61215.22,HC_MEP:55093.7,HC_FIN:36729.13,SC_ARCH:3060.76,SC_PERMIT:0.0,SC_LEGAL:4591.14,SC_DEV:3060.76,RES_HARD:12243.04,RES_SOFT:4591.14,RES_INT:2448.61,RETAIN_RATE:0.1,HC_TOTAL:244860.88,SC_TOTAL:10712.66,RES_TOTAL:19282.79,TOTAL_COST:274856.33,RETAIN_HOLD:27485.63,NET_DRAW:247370.7,CUMUL_DRAW:636253.49;HC_SITE:8745.03,HC_CONC:43725.16,HC_MASON:34980.13,HC_MEP:31482.11,HC_FIN:20988.08,SC_ARCH:1749.01,SC_PERMIT:0.0,SC_LEGAL:2623.51,SC_DEV:1749.01,RES_HARD:6996.03,RES_SOFT:2623.51,RES_INT:1399.21,RETAIN_RATE:0.1,HC_TOTAL:139920.5,SC_TOTAL:6121.52,RES_TOTAL:11018.74,TOTAL_COST:157060.76,RETAIN_HOLD:15706.08,NET_DRAW:141354.69,CUMUL_DRAW:777608.18'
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