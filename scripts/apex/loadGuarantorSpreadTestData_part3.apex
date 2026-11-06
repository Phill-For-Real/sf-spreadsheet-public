/**
 * One-time bulk test-data loader -- Guarantor, chunk part3 (5 spreads x 3 periods).
 * NOT idempotent. Writes PFS_CASH/PFS_MORTGAGES/PFS_OTHER_LIAB as line
 * values, PFS_REAL_ESTATE/PFS_INVESTMENTS as Financial_Detail_Item__c rows
 * (detail-aggregated codes, never written as a plain line value), and every
 * calculated Total as an additional line value for reporting.
 * Run: sf apex run --file scripts/apex/loadGuarantorSpreadTestData_part3.apex --target-org my-org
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
    'Camille|Fairweather|Camille Fairweather - Guarantor PFS|PFS_CASH:377294.95,PFS_MORTGAGES:1384872.89,PFS_OTHER_LIAB:94209.04,PFS_TOTAL_ASSETS:3738119.18,PFS_TOTAL_LIAB:1479081.93,PFS_NET_WORTH:2259037.25;PFS_CASH:384840.85,PFS_MORTGAGES:1318926.56,PFS_OTHER_LIAB:94209.04,PFS_TOTAL_ASSETS:3942385.02,PFS_TOTAL_LIAB:1413135.6,PFS_NET_WORTH:2529249.42;PFS_CASH:392537.67,PFS_MORTGAGES:1256120.53,PFS_OTHER_LIAB:94209.04,PFS_TOTAL_ASSETS:4160899.27,PFS_TOTAL_LIAB:1350329.57,PFS_NET_WORTH:2810569.69|HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Fairweather Estate^1440079.01^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Fairweather Family Vacation Property^882629.07^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Fairweather Brokerage Account^705918.98^Brokerage~HNW_Holding^PFS_INVESTMENTS^Fairweather Private Fund Interests^332197.17^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Fairweather Estate^1497682.17^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Fairweather Family Vacation Property^917934.24^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Fairweather Brokerage Account^776510.87^Brokerage~HNW_Holding^PFS_INVESTMENTS^Fairweather Private Fund Interests^365416.88^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Fairweather Estate^1557589.46^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Fairweather Family Vacation Property^954651.61^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Fairweather Brokerage Account^854161.96^Brokerage~HNW_Holding^PFS_INVESTMENTS^Fairweather Private Fund Interests^401958.57^Alternative Investments',
    'Lucas|Marchetti|Lucas Marchetti - Guarantor PFS|PFS_CASH:445208.04,PFS_MORTGAGES:1665424.9,PFS_OTHER_LIAB:111166.67,PFS_TOTAL_ASSETS:4326286.27,PFS_TOTAL_LIAB:1776591.56,PFS_NET_WORTH:2549694.71;PFS_CASH:454112.2,PFS_MORTGAGES:1571155.56,PFS_OTHER_LIAB:111166.67,PFS_TOTAL_ASSETS:4606739.93,PFS_TOTAL_LIAB:1682322.23,PFS_NET_WORTH:2924417.7;PFS_CASH:463194.45,PFS_MORTGAGES:1482222.23,PFS_OTHER_LIAB:111166.67,PFS_TOTAL_ASSETS:4909861.13,PFS_TOTAL_LIAB:1593388.9,PFS_NET_WORTH:3316472.24|HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Marchetti Estate^1667079.88^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Marchetti Family Vacation Property^1021758.63^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Marchetti Brokerage Account^810723.01^Brokerage~HNW_Holding^PFS_INVESTMENTS^Marchetti Private Fund Interests^381516.71^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Marchetti Estate^1750433.87^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Marchetti Family Vacation Property^1072846.57^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Marchetti Brokerage Account^903956.16^Brokerage~HNW_Holding^PFS_INVESTMENTS^Marchetti Private Fund Interests^425391.13^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Marchetti Estate^1837955.56^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Marchetti Family Vacation Property^1126488.89^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Marchetti Brokerage Account^1007911.12^Brokerage~HNW_Holding^PFS_INVESTMENTS^Marchetti Private Fund Interests^474311.11^Alternative Investments',
    'Adriana|Kowalski|Adriana Kowalski - Guarantor PFS|PFS_CASH:525345.49,PFS_MORTGAGES:1891742.44,PFS_OTHER_LIAB:131176.67,PFS_TOTAL_ASSETS:5350251.64,PFS_TOTAL_LIAB:2022919.11,PFS_NET_WORTH:3327332.53;PFS_CASH:535852.4,PFS_MORTGAGES:1818983.12,PFS_OTHER_LIAB:131176.67,PFS_TOTAL_ASSETS:5566612.28,PFS_TOTAL_LIAB:1950159.79,PFS_NET_WORTH:3616452.5;PFS_CASH:546569.45,PFS_MORTGAGES:1749022.23,PFS_OTHER_LIAB:131176.67,PFS_TOTAL_ASSETS:5793636.14,PFS_TOTAL_LIAB:1880198.9,PFS_NET_WORTH:3913437.24|HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Kowalski Estate^2044290.29^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Kowalski Family Vacation Property^1252952.11^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Kowalski Brokerage Account^1038811.35^Brokerage~HNW_Holding^PFS_INVESTMENTS^Kowalski Private Fund Interests^488852.4^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Kowalski Estate^2105619.0^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Kowalski Family Vacation Property^1290540.67^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Kowalski Brokerage Account^1111528.15^Brokerage~HNW_Holding^PFS_INVESTMENTS^Kowalski Private Fund Interests^523072.07^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Kowalski Estate^2168787.57^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Kowalski Family Vacation Property^1329256.89^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Kowalski Brokerage Account^1189335.12^Brokerage~HNW_Holding^PFS_INVESTMENTS^Kowalski Private Fund Interests^559687.11^Alternative Investments',
    'Nathaniel|Devereux|Nathaniel Devereux - Guarantor PFS|PFS_CASH:619907.68,PFS_MORTGAGES:2275390.47,PFS_OTHER_LIAB:154788.47,PFS_TOTAL_ASSETS:6189336.48,PFS_TOTAL_LIAB:2430178.94,PFS_NET_WORTH:3759157.54;PFS_CASH:632305.83,PFS_MORTGAGES:2167038.54,PFS_OTHER_LIAB:154788.47,PFS_TOTAL_ASSETS:6503403.32,PFS_TOTAL_LIAB:2321827.01,PFS_NET_WORTH:4181576.31;PFS_CASH:644951.95,PFS_MORTGAGES:2063846.23,PFS_OTHER_LIAB:154788.47,PFS_TOTAL_ASSETS:6836490.64,PFS_TOTAL_LIAB:2218634.7,PFS_NET_WORTH:4617855.94|HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Devereux Estate^2366095.9^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Devereux Family Vacation Property^1450187.81^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Devereux Brokerage Account^1192138.66^Brokerage~HNW_Holding^PFS_INVESTMENTS^Devereux Private Fund Interests^561006.43^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Devereux Estate^2460739.74^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Devereux Family Vacation Property^1508195.32^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Devereux Brokerage Account^1293470.45^Brokerage~HNW_Holding^PFS_INVESTMENTS^Devereux Private Fund Interests^608691.98^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Devereux Estate^2559169.33^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Devereux Family Vacation Property^1568523.14^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Devereux Brokerage Account^1403415.44^Brokerage~HNW_Holding^PFS_INVESTMENTS^Devereux Private Fund Interests^660430.79^Alternative Investments',
    'Priya|Sinclair|Priya Sinclair - Guarantor PFS|PFS_CASH:731491.06,PFS_MORTGAGES:2736346.4,PFS_OTHER_LIAB:182650.39,PFS_TOTAL_ASSETS:7162015.26,PFS_TOTAL_LIAB:2918996.79,PFS_NET_WORTH:4243018.47;PFS_CASH:746120.88,PFS_MORTGAGES:2581458.87,PFS_OTHER_LIAB:182650.39,PFS_TOTAL_ASSETS:7598805.12,PFS_TOTAL_LIAB:2764109.26,PFS_NET_WORTH:4834695.86;PFS_CASH:761043.3,PFS_MORTGAGES:2435338.55,PFS_OTHER_LIAB:182650.39,PFS_TOTAL_ASSETS:8067058.96,PFS_TOTAL_LIAB:2617988.94,PFS_NET_WORTH:5449070.01|HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Sinclair Estate^2739065.58^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Sinclair Family Vacation Property^1678782.13^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Sinclair Brokerage Account^1368620.01^Brokerage~HNW_Holding^PFS_INVESTMENTS^Sinclair Private Fund Interests^644056.48^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Sinclair Estate^2876018.86^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Sinclair Family Vacation Property^1762721.24^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Sinclair Brokerage Account^1505482.01^Brokerage~HNW_Holding^PFS_INVESTMENTS^Sinclair Private Fund Interests^708462.12^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Sinclair Estate^3019819.81^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Sinclair Family Vacation Property^1850857.3^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Sinclair Brokerage Account^1656030.22^Brokerage~HNW_Holding^PFS_INVESTMENTS^Sinclair Private Fund Interests^779308.34^Alternative Investments'
};

List<Contact> contactsToInsert = new List<Contact>();
List<String> labels = new List<String>();
List<List<String>> periodStrsPerSubject = new List<List<String>>();
List<List<String>> detailStrsPerSubject = new List<List<String>>();
for (String line : SUBJECT_DATA) {
    List<String> parts = line.split('\\|', 5);
    contactsToInsert.add(new Contact(FirstName = parts[0], LastName = parts[1]));
    labels.add(parts[2]);
    periodStrsPerSubject.add(parts[3].split(';'));
    detailStrsPerSubject.add(parts[4].split(';'));
}
insert contactsToInsert;
System.debug('Inserted ' + contactsToInsert.size() + ' Guarantor contacts.');

List<Financial_Spread__c> spreadsToInsert = new List<Financial_Spread__c>();
for (Integer i = 0; i < contactsToInsert.size(); i++) {
    spreadsToInsert.add(new Financial_Spread__c(Contact__c = contactsToInsert[i].Id, Spread_Label__c = labels[i], Statement_Category__c = 'Guarantor', Status__c = 'Draft'));
}
insert spreadsToInsert;
System.debug('Inserted ' + spreadsToInsert.size() + ' Guarantor spreads.');

List<String> periodLabels = new List<String>{'FY2024', 'FY2025', 'FY2026'};
List<Date> periodDates = new List<Date>{Date.valueOf('2024-12-31'), Date.valueOf('2025-12-31'), Date.valueOf('2026-12-31')};
List<Financial_Period__c> periodsToInsert = new List<Financial_Period__c>();
for (Integer s = 0; s < spreadsToInsert.size(); s++) {
    for (Integer p = 0; p < 3; p++) {
        periodsToInsert.add(new Financial_Period__c(Financial_Spread__c = spreadsToInsert[s].Id, Period_Label__c = periodLabels[p], Period_End_Date__c = periodDates[p], Period_Type__c = 'Historical', Sequence__c = p + 1, Scenario__c = 'Base'));
    }
}
insert periodsToInsert;
System.debug('Inserted ' + periodsToInsert.size() + ' Guarantor periods.');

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
insert valuesToInsert;
System.debug('Inserted ' + valuesToInsert.size() + ' Guarantor line values.');

List<Financial_Detail_Item__c> detailItemsToInsert = new List<Financial_Detail_Item__c>();
for (Integer s = 0; s < detailStrsPerSubject.size(); s++) {
    for (Integer p = 0; p < 3; p++) {
        Id periodId = periodsToInsert[s * 3 + p].Id;
        String periodItemsStr = detailStrsPerSubject[s][p];
        if (String.isBlank(periodItemsStr)) continue;
        for (String itemStr : periodItemsStr.split('~')) {
            List<String> f = itemStr.split('\\^');
            detailItemsToInsert.add(new Financial_Detail_Item__c(Financial_Period__c = periodId, Detail_Type__c = f[0], Target_Line_Item_Code__c = f[1], Item_Name__c = f[2], Amount__c = Decimal.valueOf(f[3]), Detail_1__c = (f.size() > 4 && String.isNotBlank(f[4])) ? f[4] : null));
        }
    }
}
insert detailItemsToInsert;
System.debug('Inserted ' + detailItemsToInsert.size() + ' Guarantor detail items.');

List<AggregateResult> checkAgg = [SELECT Target_Line_Item_Code__c, SUM(Amount__c) total FROM Financial_Detail_Item__c WHERE Financial_Period__c = :periodsToInsert[2].Id GROUP BY Target_Line_Item_Code__c];
for (AggregateResult ar : checkAgg) { System.debug('CHECK ' + ar.get('Target_Line_Item_Code__c') + ' sum = ' + ar.get('total')); }