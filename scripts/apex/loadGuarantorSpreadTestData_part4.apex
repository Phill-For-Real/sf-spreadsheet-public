/**
 * One-time bulk test-data loader -- Guarantor, chunk part4 (5 spreads x 3 periods).
 * NOT idempotent. Writes PFS_CASH/PFS_MORTGAGES/PFS_OTHER_LIAB as line
 * values, PFS_REAL_ESTATE/PFS_INVESTMENTS as Financial_Detail_Item__c rows
 * (detail-aggregated codes, never written as a plain line value), and every
 * calculated Total as an additional line value for reporting.
 * Run: sf apex run --file scripts/apex/loadGuarantorSpreadTestData_part4.apex --target-org my-org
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
    'Owen|Albright|Owen Albright - Guarantor PFS|PFS_CASH:863159.45,PFS_MORTGAGES:3108193.37,PFS_OTHER_LIAB:215527.46,PFS_TOTAL_ASSETS:8592122.08,PFS_TOTAL_LIAB:3323720.83,PFS_NET_WORTH:5268401.25;PFS_CASH:880422.64,PFS_MORTGAGES:2988647.47,PFS_OTHER_LIAB:215527.46,PFS_TOTAL_ASSETS:9037730.62,PFS_TOTAL_LIAB:3204174.93,PFS_NET_WORTH:5833555.68;PFS_CASH:898031.09,PFS_MORTGAGES:2873699.49,PFS_OTHER_LIAB:215527.46,PFS_TOTAL_ASSETS:9519129.57,PFS_TOTAL_LIAB:3089226.95,PFS_NET_WORTH:6429902.61|HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Albright Estate^3358834.36^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Albright Family Vacation Property^2058640.41^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Albright Brokerage Account^1571811.74^Brokerage~HNW_Holding^PFS_INVESTMENTS^Albright Private Fund Interests^739676.11^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Albright Estate^3459599.39^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Albright Family Vacation Property^2120399.63^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Albright Brokerage Account^1752570.09^Brokerage~HNW_Holding^PFS_INVESTMENTS^Albright Private Fund Interests^824738.87^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Albright Estate^3563387.37^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Albright Family Vacation Property^2184011.61^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Albright Brokerage Account^1954115.65^Brokerage~HNW_Holding^PFS_INVESTMENTS^Albright Private Fund Interests^919583.84^Alternative Investments',
    'Beatrice|Castellano|Beatrice Castellano - Guarantor PFS|PFS_CASH:1018528.15,PFS_MORTGAGES:3738539.35,PFS_OTHER_LIAB:254322.41,PFS_TOTAL_ASSETS:10250604.92,PFS_TOTAL_LIAB:3992861.76,PFS_NET_WORTH:6257743.16;PFS_CASH:1038898.71,PFS_MORTGAGES:3560513.67,PFS_OTHER_LIAB:254322.41,PFS_TOTAL_ASSETS:10729112.57,PFS_TOTAL_LIAB:3814836.08,PFS_NET_WORTH:6914276.49;PFS_CASH:1059676.69,PFS_MORTGAGES:3390965.4,PFS_OTHER_LIAB:254322.41,PFS_TOTAL_ASSETS:11232572.89,PFS_TOTAL_LIAB:3645287.81,PFS_NET_WORTH:7587285.09|HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Castellano Estate^3887571.28^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Castellano Family Vacation Property^2382704.98^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Castellano Brokerage Account^2014024.35^Brokerage~HNW_Holding^PFS_INVESTMENTS^Castellano Private Fund Interests^947776.16^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Castellano Estate^4043074.13^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Castellano Family Vacation Property^2478013.18^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Castellano Brokerage Account^2155006.05^Brokerage~HNW_Holding^PFS_INVESTMENTS^Castellano Private Fund Interests^1014120.49^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Castellano Estate^4204797.1^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Castellano Family Vacation Property^2577133.71^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Castellano Brokerage Account^2305856.47^Brokerage~HNW_Holding^PFS_INVESTMENTS^Castellano Private Fund Interests^1085108.93^Alternative Investments',
    'Mateo|Hartwell|Mateo Hartwell - Guarantor PFS|PFS_CASH:1201863.22,PFS_MORTGAGES:4495904.7,PFS_OTHER_LIAB:300100.44,PFS_TOTAL_ASSETS:11859487.1,PFS_TOTAL_LIAB:4796005.13,PFS_NET_WORTH:7063481.97;PFS_CASH:1225900.48,PFS_MORTGAGES:4241419.52,PFS_OTHER_LIAB:300100.44,PFS_TOTAL_ASSETS:12535369.11,PFS_TOTAL_LIAB:4541519.96,PFS_NET_WORTH:7993849.15;PFS_CASH:1250418.49,PFS_MORTGAGES:4001339.17,PFS_OTHER_LIAB:300100.44,PFS_TOTAL_ASSETS:13254436.01,PFS_TOTAL_LIAB:4301439.61,PFS_NET_WORTH:8952996.4|HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Hartwell Estate^4500372.4^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Hartwell Family Vacation Property^2758292.76^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Hartwell Brokerage Account^2311291.93^Brokerage~HNW_Holding^PFS_INVESTMENTS^Hartwell Private Fund Interests^1087666.79^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Hartwell Estate^4725391.02^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Hartwell Family Vacation Property^2896207.4^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Hartwell Brokerage Account^2507751.74^Brokerage~HNW_Holding^PFS_INVESTMENTS^Hartwell Private Fund Interests^1180118.47^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Hartwell Estate^4961660.58^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Hartwell Family Vacation Property^3041017.77^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Hartwell Brokerage Account^2720910.64^Brokerage~HNW_Holding^PFS_INVESTMENTS^Hartwell Private Fund Interests^1280428.54^Alternative Investments',
    'Fiona|Beaumont|Fiona Beaumont - Guarantor PFS|PFS_CASH:1418198.6,PFS_MORTGAGES:5106861.17,PFS_OTHER_LIAB:354118.52,PFS_TOTAL_ASSETS:14221415.42,PFS_TOTAL_LIAB:5460979.69,PFS_NET_WORTH:8760435.74;PFS_CASH:1446562.57,PFS_MORTGAGES:4910443.43,PFS_OTHER_LIAB:354118.52,PFS_TOTAL_ASSETS:14907025.17,PFS_TOTAL_LIAB:5264561.95,PFS_NET_WORTH:9642463.22;PFS_CASH:1475493.82,PFS_MORTGAGES:4721580.22,PFS_OTHER_LIAB:354118.52,PFS_TOTAL_ASSETS:15640234.49,PFS_TOTAL_LIAB:5075698.74,PFS_NET_WORTH:10564535.75|HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Beaumont Estate^5518672.33^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Beaumont Family Vacation Property^3382412.08^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Beaumont Brokerage Account^2653450.04^Brokerage~HNW_Holding^PFS_INVESTMENTS^Beaumont Private Fund Interests^1248682.37^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Beaumont Estate^5684232.5^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Beaumont Family Vacation Property^3483884.44^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Beaumont Brokerage Account^2918795.05^Brokerage~HNW_Holding^PFS_INVESTMENTS^Beaumont Private Fund Interests^1373550.61^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Beaumont Estate^5854759.48^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Beaumont Family Vacation Property^3588400.97^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Beaumont Brokerage Account^3210674.55^Brokerage~HNW_Holding^PFS_INVESTMENTS^Beaumont Private Fund Interests^1510905.67^Alternative Investments',
    'Gabriel|Pemberton|Gabriel Pemberton - Guarantor PFS|PFS_CASH:1673474.34,PFS_MORTGAGES:6142539.79,PFS_OTHER_LIAB:417859.85,PFS_TOTAL_ASSETS:16457200.14,PFS_TOTAL_LIAB:6560399.64,PFS_NET_WORTH:9896800.5;PFS_CASH:1706943.83,PFS_MORTGAGES:5850037.9,PFS_OTHER_LIAB:417859.85,PFS_TOTAL_ASSETS:17418128.25,PFS_TOTAL_LIAB:6267897.75,PFS_NET_WORTH:11150230.5;PFS_CASH:1741082.71,PFS_MORTGAGES:5571464.67,PFS_OTHER_LIAB:417859.85,PFS_TOTAL_ASSETS:18455476.7,PFS_TOTAL_LIAB:5989324.52,PFS_NET_WORTH:12466152.19|HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Pemberton Estate^6387404.02^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Pemberton Family Vacation Property^3914860.53^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Pemberton Brokerage Account^3047393.65^Brokerage~HNW_Holding^PFS_INVESTMENTS^Pemberton Private Fund Interests^1434067.6^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Pemberton Estate^6642900.18^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Pemberton Family Vacation Property^4071454.95^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Pemberton Brokerage Account^3397843.92^Brokerage~HNW_Holding^PFS_INVESTMENTS^Pemberton Private Fund Interests^1598985.37^Alternative Investments;HNW_Holding^PFS_REAL_ESTATE^Primary Residence - Pemberton Estate^6908616.18^Primary Residence~HNW_Holding^PFS_REAL_ESTATE^Pemberton Family Vacation Property^4234313.15^Vacation Property~HNW_Holding^PFS_INVESTMENTS^Pemberton Brokerage Account^3788595.97^Brokerage~HNW_Holding^PFS_INVESTMENTS^Pemberton Private Fund Interests^1782868.69^Alternative Investments'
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