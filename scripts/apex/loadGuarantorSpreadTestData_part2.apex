/**
 * One-time bulk test-data loader -- Guarantor, chunk part2 (5 spreads x 3 periods).
 * NOT idempotent. Writes PFS_CASH/PFS_MORTGAGES/PFS_OTHER_LIAB as line
 * values, PFS_REAL_ESTATE/PFS_INVESTMENTS as Financial_Detail_Item__c rows
 * (detail-aggregated codes, never written as a plain line value), and every
 * calculated Total as an additional line value for reporting.
 * Run: sf apex run --file scripts/apex/loadGuarantorSpreadTestData_part2.apex --target-org my-org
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
    'Julian|Beaumont|Julian Beaumont - Guarantor PFS|PFS_CASH:164919.1,PFS_MORTGAGES:616925.91,PFS_OTHER_LIAB:41179.64,PFS_TOTAL_ASSETS:1627353.19,PFS_TOTAL_LIAB:658105.55,PFS_NET_WORTH:969247.64;PFS_CASH:168217.48,PFS_MORTGAGES:582005.57,PFS_OTHER_LIAB:41179.64,PFS_TOTAL_ASSETS:1720097.4,PFS_TOTAL_LIAB:623185.21,PFS_NET_WORTH:1096912.19;PFS_CASH:171581.83,PFS_MORTGAGES:549061.86,PFS_OTHER_LIAB:41179.64,PFS_TOTAL_ASSETS:1818767.42,PFS_TOTAL_LIAB:590241.5,PFS_NET_WORTH:1228525.92|HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Beaumont Estate^617538.96^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Beaumont Family Vacation Property^378491.62^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Beaumont Brokerage Account^317154.38^Brokerage~HNW_Holding^PFS_INVESTMENTS^Beaumont Private Fund Interests^149249.12^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Beaumont Estate^648415.91^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Beaumont Family Vacation Property^397416.2^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Beaumont Brokerage Account^344112.5^Brokerage~HNW_Holding^PFS_INVESTMENTS^Beaumont Private Fund Interests^161935.3^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Beaumont Estate^680836.71^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Beaumont Family Vacation Property^417287.01^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Beaumont Brokerage Account^373362.07^Brokerage~HNW_Holding^PFS_INVESTMENTS^Beaumont Private Fund Interests^175699.8^Alternative Investments',
    'Natasha|Castellan|Natasha Castellan - Guarantor PFS|PFS_CASH:194604.54,PFS_MORTGAGES:700761.07,PFS_OTHER_LIAB:48591.97,PFS_TOTAL_ASSETS:1951455.87,PFS_TOTAL_LIAB:749353.04,PFS_NET_WORTH:1202102.83;PFS_CASH:198496.63,PFS_MORTGAGES:673808.72,PFS_OTHER_LIAB:48591.97,PFS_TOTAL_ASSETS:2045534.92,PFS_TOTAL_LIAB:722400.69,PFS_NET_WORTH:1323134.22;PFS_CASH:202466.56,PFS_MORTGAGES:647893.0,PFS_OTHER_LIAB:48591.97,PFS_TOTAL_ASSETS:2146145.55,PFS_TOTAL_LIAB:696484.97,PFS_NET_WORTH:1449660.58|HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Castellan Estate^757269.6^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Castellan Family Vacation Property^464132.98^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Castellan Brokerage Account^364105.16^Brokerage~HNW_Holding^PFS_INVESTMENTS^Castellan Private Fund Interests^171343.6^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Castellan Estate^779987.69^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Castellan Family Vacation Property^478056.97^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Castellan Brokerage Account^400515.67^Brokerage~HNW_Holding^PFS_INVESTMENTS^Castellan Private Fund Interests^188477.96^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Castellan Estate^803387.32^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Castellan Family Vacation Property^492398.68^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Castellan Brokerage Account^440567.24^Brokerage~HNW_Holding^PFS_INVESTMENTS^Castellan Private Fund Interests^207325.76^Alternative Investments',
    'Desmond|Whitmore|Desmond Whitmore - Guarantor PFS|PFS_CASH:229633.36,PFS_MORTGAGES:842876.39,PFS_OTHER_LIAB:57338.53,PFS_TOTAL_ASSETS:2258249.19,PFS_TOTAL_LIAB:900214.92,PFS_NET_WORTH:1358034.27;PFS_CASH:234226.02,PFS_MORTGAGES:802739.42,PFS_OTHER_LIAB:57338.53,PFS_TOTAL_ASSETS:2390107.29,PFS_TOTAL_LIAB:860077.95,PFS_NET_WORTH:1530029.34;PFS_CASH:238910.54,PFS_MORTGAGES:764513.74,PFS_OTHER_LIAB:57338.53,PFS_TOTAL_ASSETS:2532451.75,PFS_TOTAL_LIAB:821852.27,PFS_NET_WORTH:1710599.48|HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Whitmore Estate^876476.55^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Whitmore Family Vacation Property^537195.3^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Whitmore Brokerage Account^418161.91^Brokerage~HNW_Holding^PFS_INVESTMENTS^Whitmore Private Fund Interests^196782.08^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Whitmore Estate^911535.61^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Whitmore Family Vacation Property^558683.11^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Whitmore Brokerage Account^466250.53^Brokerage~HNW_Holding^PFS_INVESTMENTS^Whitmore Private Fund Interests^219412.01^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Whitmore Estate^947997.03^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Whitmore Family Vacation Property^581030.44^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Whitmore Brokerage Account^519869.34^Brokerage~HNW_Holding^PFS_INVESTMENTS^Whitmore Private Fund Interests^244644.4^Alternative Investments',
    'Ingrid|Rousseau|Ingrid Rousseau - Guarantor PFS|PFS_CASH:270967.36,PFS_MORTGAGES:1013629.01,PFS_OTHER_LIAB:67659.47,PFS_TOTAL_ASSETS:2695429.46,PFS_TOTAL_LIAB:1081288.47,PFS_NET_WORTH:1614140.98;PFS_CASH:276386.71,PFS_MORTGAGES:956253.78,PFS_OTHER_LIAB:67659.47,PFS_TOTAL_ASSETS:2837830.95,PFS_TOTAL_LIAB:1023913.25,PFS_NET_WORTH:1813917.7;PFS_CASH:281914.44,PFS_MORTGAGES:902126.21,PFS_OTHER_LIAB:67659.47,PFS_TOTAL_ASSETS:2988293.07,PFS_TOTAL_LIAB:969785.67,PFS_NET_WORTH:2018507.39|HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Rousseau Estate^1014636.28^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Rousseau Family Vacation Property^621873.85^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Rousseau Brokerage Account^535807.34^Brokerage~HNW_Holding^PFS_INVESTMENTS^Rousseau Private Fund Interests^252144.63^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Rousseau Estate^1065368.09^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Rousseau Family Vacation Property^652967.54^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Rousseau Brokerage Account^573313.85^Brokerage~HNW_Holding^PFS_INVESTMENTS^Rousseau Private Fund Interests^269794.75^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Rousseau Estate^1118636.5^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Rousseau Family Vacation Property^685615.92^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Rousseau Brokerage Account^613445.82^Brokerage~HNW_Holding^PFS_INVESTMENTS^Rousseau Private Fund Interests^288680.39^Alternative Investments',
    'Rafael|Lindqvist|Rafael Lindqvist - Guarantor PFS|PFS_CASH:319741.48,PFS_MORTGAGES:1151372.85,PFS_OTHER_LIAB:79838.17,PFS_TOTAL_ASSETS:3230797.74,PFS_TOTAL_LIAB:1231211.02,PFS_NET_WORTH:1999586.71;PFS_CASH:326136.31,PFS_MORTGAGES:1107089.28,PFS_OTHER_LIAB:79838.17,PFS_TOTAL_ASSETS:3374258.15,PFS_TOTAL_LIAB:1186927.45,PFS_NET_WORTH:2187330.7;PFS_CASH:332659.04,PFS_MORTGAGES:1064508.93,PFS_OTHER_LIAB:79838.17,PFS_TOTAL_ASSETS:3526185.82,PFS_TOTAL_LIAB:1144347.1,PFS_NET_WORTH:2381838.72|HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Lindqvist Estate^1244218.18^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Lindqvist Family Vacation Property^762585.34^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Lindqvist Brokerage Account^614891.86^Brokerage~HNW_Holding^PFS_INVESTMENTS^Lindqvist Private Fund Interests^289360.88^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Lindqvist Estate^1281544.73^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Lindqvist Family Vacation Property^785462.9^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Lindqvist Brokerage Account^667157.67^Brokerage~HNW_Holding^PFS_INVESTMENTS^Lindqvist Private Fund Interests^313956.55^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Lindqvist Estate^1319991.07^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Lindqvist Family Vacation Property^809026.78^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Lindqvist Brokerage Account^723866.07^Brokerage~HNW_Holding^PFS_INVESTMENTS^Lindqvist Private Fund Interests^340642.86^Alternative Investments'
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