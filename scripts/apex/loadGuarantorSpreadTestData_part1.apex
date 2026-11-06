/**
 * One-time bulk test-data loader -- Guarantor, chunk part1 (5 spreads x 3 periods).
 * NOT idempotent. Writes PFS_CASH/PFS_MORTGAGES/PFS_OTHER_LIAB as line
 * values, PFS_REAL_ESTATE/PFS_INVESTMENTS as Financial_Detail_Item__c rows
 * (detail-aggregated codes, never written as a plain line value), and every
 * calculated Total as an additional line value for reporting.
 * Run: sf apex run --file scripts/apex/loadGuarantorSpreadTestData_part1.apex --target-org my-org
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
    'Victoria|Ashford|Victoria Ashford - Guarantor PFS|PFS_CASH:72087.66,PFS_MORTGAGES:259584.0,PFS_OTHER_LIAB:18000.0,PFS_TOTAL_ASSETS:734158.99,PFS_TOTAL_LIAB:277584.0,PFS_NET_WORTH:456574.99;PFS_CASH:73529.41,PFS_MORTGAGES:249600.0,PFS_OTHER_LIAB:18000.0,PFS_TOTAL_ASSETS:763847.89,PFS_TOTAL_LIAB:267600.0,PFS_NET_WORTH:496247.89;PFS_CASH:75000.0,PFS_MORTGAGES:240000.0,PFS_OTHER_LIAB:18000.0,PFS_TOTAL_ASSETS:795000.0,PFS_TOTAL_LIAB:258000.0,PFS_NET_WORTH:537000.0|HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Ashford Estate^280516.54^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Ashford Family Vacation Property^171929.49^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Ashford Brokerage Account^142545.2^Brokerage~HNW_Holding^PFS_INVESTMENTS^Ashford Private Fund Interests^67080.09^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Ashford Estate^288932.04^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Ashford Family Vacation Property^177087.38^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Ashford Brokerage Account^152523.36^Brokerage~HNW_Holding^PFS_INVESTMENTS^Ashford Private Fund Interests^71775.7^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Ashford Estate^297600.0^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Ashford Family Vacation Property^182400.0^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Ashford Brokerage Account^163200.0^Brokerage~HNW_Holding^PFS_INVESTMENTS^Ashford Private Fund Interests^76800.0^Alternative Investments',
    'Marcus|Winthrop|Marcus Winthrop - Guarantor PFS|PFS_CASH:85063.44,PFS_MORTGAGES:312228.0,PFS_OTHER_LIAB:21240.0,PFS_TOTAL_ASSETS:849297.81,PFS_TOTAL_LIAB:333468.0,PFS_NET_WORTH:515829.81;PFS_CASH:86764.71,PFS_MORTGAGES:297360.0,PFS_OTHER_LIAB:21240.0,PFS_TOTAL_ASSETS:892393.92,PFS_TOTAL_LIAB:318600.0,PFS_NET_WORTH:573793.92;PFS_CASH:88500.0,PFS_MORTGAGES:283200.0,PFS_OTHER_LIAB:21240.0,PFS_TOTAL_ASSETS:938100.0,PFS_TOTAL_LIAB:304440.0,PFS_NET_WORTH:633660.0|HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Winthrop Estate^324674.56^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Winthrop Family Vacation Property^198994.08^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Winthrop Brokerage Account^163584.7^Brokerage~HNW_Holding^PFS_INVESTMENTS^Winthrop Private Fund Interests^76981.04^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Winthrop Estate^337661.54^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Winthrop Family Vacation Property^206953.85^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Winthrop Brokerage Account^177489.4^Brokerage~HNW_Holding^PFS_INVESTMENTS^Winthrop Private Fund Interests^83524.42^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Winthrop Estate^351168.0^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Winthrop Family Vacation Property^215232.0^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Winthrop Brokerage Account^192576.0^Brokerage~HNW_Holding^PFS_INVESTMENTS^Winthrop Private Fund Interests^90624.0^Alternative Investments',
    'Elena|Delacroix|Elena Delacroix - Guarantor PFS|PFS_CASH:100374.86,PFS_MORTGAGES:375480.15,PFS_OTHER_LIAB:25063.2,PFS_TOTAL_ASSETS:982768.33,PFS_TOTAL_LIAB:400543.35,PFS_NET_WORTH:582224.98;PFS_CASH:102382.35,PFS_MORTGAGES:354226.56,PFS_OTHER_LIAB:25063.2,PFS_TOTAL_ASSETS:1042704.43,PFS_TOTAL_LIAB:379289.76,PFS_NET_WORTH:663414.67;PFS_CASH:104430.0,PFS_MORTGAGES:334176.0,PFS_OTHER_LIAB:25063.2,PFS_TOTAL_ASSETS:1106958.0,PFS_TOTAL_LIAB:359239.2,PFS_NET_WORTH:747718.8|HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Delacroix Estate^375853.28^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Delacroix Family Vacation Property^230361.69^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Delacroix Brokerage Account^187801.39^Brokerage~HNW_Holding^PFS_INVESTMENTS^Delacroix Private Fund Interests^88377.12^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Delacroix Estate^394645.94^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Delacroix Family Vacation Property^241879.77^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Delacroix Brokerage Account^206581.53^Brokerage~HNW_Holding^PFS_INVESTMENTS^Delacroix Private Fund Interests^97214.84^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Delacroix Estate^414378.24^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Delacroix Family Vacation Property^253973.76^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Delacroix Brokerage Account^227239.68^Brokerage~HNW_Holding^PFS_INVESTMENTS^Delacroix Private Fund Interests^106936.32^Alternative Investments',
    'Theodore|Harrington|Theodore Harrington - Guarantor PFS|PFS_CASH:118442.33,PFS_MORTGAGES:426504.82,PFS_OTHER_LIAB:29574.58,PFS_TOTAL_ASSETS:1179006.91,PFS_TOTAL_LIAB:456079.39,PFS_NET_WORTH:722927.52;PFS_CASH:120811.18,PFS_MORTGAGES:410100.79,PFS_OTHER_LIAB:29574.58,PFS_TOTAL_ASSETS:1240153.1,PFS_TOTAL_LIAB:439675.36,PFS_NET_WORTH:800477.74;PFS_CASH:123227.4,PFS_MORTGAGES:394327.68,PFS_OTHER_LIAB:29574.58,PFS_TOTAL_ASSETS:1306210.44,PFS_TOTAL_LIAB:423902.26,PFS_NET_WORTH:882308.18|HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Harrington Estate^460897.66^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Harrington Family Vacation Property^282485.66^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Harrington Brokerage Account^215683.26^Brokerage~HNW_Holding^PFS_INVESTMENTS^Harrington Private Fund Interests^101498.01^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Harrington Estate^474724.59^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Harrington Family Vacation Property^290960.23^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Harrington Brokerage Account^240486.84^Brokerage~HNW_Holding^PFS_INVESTMENTS^Harrington Private Fund Interests^113170.28^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Harrington Estate^488966.32^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Harrington Family Vacation Property^299689.04^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Harrington Brokerage Account^268142.82^Brokerage~HNW_Holding^PFS_INVESTMENTS^Harrington Private Fund Interests^126184.86^Alternative Investments',
    'Simone|Okafor|Simone Okafor - Guarantor PFS|PFS_CASH:139761.95,PFS_MORTGAGES:513000.6,PFS_OTHER_LIAB:34898.0,PFS_TOTAL_ASSETS:1406583.14,PFS_TOTAL_LIAB:547898.59,PFS_NET_WORTH:858684.55;PFS_CASH:142557.19,PFS_MORTGAGES:488572.0,PFS_OTHER_LIAB:34898.0,PFS_TOTAL_ASSETS:1472243.73,PFS_TOTAL_LIAB:523470.0,PFS_NET_WORTH:948773.74;PFS_CASH:145408.33,PFS_MORTGAGES:465306.66,PFS_OTHER_LIAB:34898.0,PFS_TOTAL_ASSETS:1541328.32,PFS_TOTAL_LIAB:500204.66,PFS_NET_WORTH:1041123.66|HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Okafor Estate^533450.69^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Okafor Family Vacation Property^326953.65^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Okafor Brokerage Account^276363.46^Brokerage~HNW_Holding^PFS_INVESTMENTS^Okafor Private Fund Interests^130053.4^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Okafor Estate^554788.71^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Okafor Family Vacation Property^340031.79^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Okafor Brokerage Account^295708.91^Brokerage~HNW_Holding^PFS_INVESTMENTS^Okafor Private Fund Interests^139157.13^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Okafor Estate^576980.26^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Okafor Family Vacation Property^353633.06^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Okafor Brokerage Account^316408.53^Brokerage~HNW_Holding^PFS_INVESTMENTS^Okafor Private Fund Interests^148898.13^Alternative Investments'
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