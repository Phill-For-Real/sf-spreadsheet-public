/**
 * One-time bulk test-data loader -- CRE_NOI, chunk part2 (5 spreads x 3 periods).
 * NOT idempotent. REV_GPR is detail-aggregated (written as 3
 * Financial_Detail_Item__c Rent_Roll_Tenant rows per period, never a plain
 * line value). LT_DEBT/FIXED_ASSETS are written even though no Balance
 * Sheet grid renders for a Location subject, so KeyRatios' 4 CRE-specific
 * ratios resolve (cross-statement references only need a value to exist
 * for that code+period, not a visible grid).
 * Run: sf apex run --file scripts/apex/loadCreNoiSpreadTestData_part2.apex --target-org my-org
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
    'Stonebridge Square|Stonebridge Square - CRE Rent Roll & NOI|REV_REIMB:149404.59,REV_OTHER:18675.57,VAC_CREDIT:62251.91,CONCESS:12450.38,EXP_TAX:163955.97,EXP_INS:46844.56,EXP_UTIL:93689.13,EXP_MAINT:70266.85,EXP_MGMT:70266.85,EXP_GA:23422.28,CAP_REPLACE:34798.82,CAP_TI:26099.11,CAP_LC:13049.56,CAP_EX:13049.56,REV_GROSS:1413118.4,EGI:1338416.1,TOTAL_OPEX:468445.64,NOI:869970.47,TOTAL_CAP:86997.05,NCF:782973.42,LT_DEBT:7908822.42,FIXED_ASSETS:12428149.52,CRE_DSCR:0.11,DEBT_YIELD:0.11,CAP_RATE:0.07,OER:0.35;REV_REIMB:156874.82,REV_OTHER:19609.35,VAC_CREDIT:65364.51,CONCESS:13072.9,EXP_TAX:172153.77,EXP_INS:49186.79,EXP_UTIL:98373.58,EXP_MAINT:73780.19,EXP_MGMT:73780.19,EXP_GA:24593.4,CAP_REPLACE:36538.76,CAP_TI:27404.07,CAP_LC:13702.03,CAP_EX:13702.03,REV_GROSS:1483774.32,EGI:1405336.91,TOTAL_OPEX:491867.92,NOI:913468.99,TOTAL_CAP:91346.9,NCF:822122.09,LT_DEBT:8304263.55,FIXED_ASSETS:13049557.0,CRE_DSCR:0.11,DEBT_YIELD:0.11,CAP_RATE:0.07,OER:0.35;REV_REIMB:164718.56,REV_OTHER:20589.82,VAC_CREDIT:68632.73,CONCESS:13726.55,EXP_TAX:180761.46,EXP_INS:51646.13,EXP_UTIL:103292.26,EXP_MAINT:77469.2,EXP_MGMT:77469.2,EXP_GA:25823.07,CAP_REPLACE:38365.7,CAP_TI:28774.27,CAP_LC:14387.14,CAP_EX:14387.14,REV_GROSS:1557963.03,EGI:1475603.75,TOTAL_OPEX:516461.31,NOI:959142.44,TOTAL_CAP:95914.24,NCF:863228.2,LT_DEBT:8719476.72,FIXED_ASSETS:13702034.85,CRE_DSCR:0.11,DEBT_YIELD:0.11,CAP_RATE:0.07,OER:0.35|Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 105^560267.21^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 205^410862.62^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 305^273908.41^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 105^588280.57^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 205^431405.75^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 305^287603.83^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 105^617694.59^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 205^452976.04^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 305^301984.02^Suite 300^5,200 sq ft^2027-09-30',
    'Lakeshore Pavilion|Lakeshore Pavilion - CRE Rent Roll & NOI|REV_REIMB:176297.41,REV_OTHER:22037.18,VAC_CREDIT:73457.26,CONCESS:14691.45,EXP_TAX:210051.02,EXP_INS:60014.58,EXP_UTIL:120029.16,EXP_MAINT:90021.87,EXP_MGMT:90021.87,EXP_GA:30007.29,CAP_REPLACE:39167.41,CAP_TI:29375.56,CAP_LC:14687.78,CAP_EX:14687.78,REV_GROSS:1667479.71,EGI:1579331.0,TOTAL_OPEX:600145.78,NOI:979185.22,TOTAL_CAP:97918.52,NCF:881266.7,LT_DEBT:8159876.84,FIXED_ASSETS:19583704.41,CRE_DSCR:0.12,DEBT_YIELD:0.12,CAP_RATE:0.05,OER:0.38;REV_REIMB:185112.28,REV_OTHER:23139.04,VAC_CREDIT:77130.12,CONCESS:15426.02,EXP_TAX:220553.57,EXP_INS:63015.31,EXP_UTIL:126030.61,EXP_MAINT:94522.96,EXP_MGMT:94522.96,EXP_GA:31507.65,CAP_REPLACE:41125.78,CAP_TI:30844.33,CAP_LC:15422.17,CAP_EX:15422.17,REV_GROSS:1750853.69,EGI:1658297.55,TOTAL_OPEX:630153.07,NOI:1028144.48,TOTAL_CAP:102814.45,NCF:925330.03,LT_DEBT:8567870.68,FIXED_ASSETS:20562889.63,CRE_DSCR:0.12,DEBT_YIELD:0.12,CAP_RATE:0.05,OER:0.38;REV_REIMB:194367.9,REV_OTHER:24295.99,VAC_CREDIT:80986.62,CONCESS:16197.32,EXP_TAX:231581.25,EXP_INS:66166.07,EXP_UTIL:132332.14,EXP_MAINT:99249.11,EXP_MGMT:99249.11,EXP_GA:33083.04,CAP_REPLACE:43182.07,CAP_TI:32386.55,CAP_LC:16193.28,CAP_EX:16193.28,REV_GROSS:1838396.38,EGI:1741212.43,TOTAL_OPEX:661660.72,NOI:1079551.71,TOTAL_CAP:107955.17,NCF:971596.54,LT_DEBT:8996264.21,FIXED_ASSETS:21591034.12,CRE_DSCR:0.12,DEBT_YIELD:0.12,CAP_RATE:0.05,OER:0.38|Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 106^661115.3^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 206^484817.89^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 306^323211.93^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 106^694171.07^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 206^509058.78^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 306^339372.52^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 106^728879.62^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 206^534511.72^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 306^356341.15^Suite 300^5,200 sq ft^2027-09-30',
    'Hillcrest Centre|Hillcrest Centre - CRE Rent Roll & NOI|REV_REIMB:208030.95,REV_OTHER:26003.87,VAC_CREDIT:86679.56,CONCESS:17335.91,EXP_TAX:267428.12,EXP_INS:76408.03,EXP_UTIL:152816.07,EXP_MAINT:114612.05,EXP_MGMT:114612.05,EXP_GA:38204.02,CAP_REPLACE:43981.21,CAP_TI:32985.91,CAP_LC:16492.95,CAP_EX:16492.95,REV_GROSS:1967626.06,EGI:1863610.58,TOTAL_OPEX:764080.34,NOI:1099530.24,TOTAL_CAP:109953.02,NCF:989577.22,LT_DEBT:8457924.95,FIXED_ASSETS:18325504.05,CRE_DSCR:0.13,DEBT_YIELD:0.13,CAP_RATE:0.06,OER:0.41;REV_REIMB:218432.5,REV_OTHER:27304.06,VAC_CREDIT:91013.54,CONCESS:18202.71,EXP_TAX:280799.52,EXP_INS:80228.44,EXP_UTIL:160456.87,EXP_MAINT:120342.65,EXP_MGMT:120342.65,EXP_GA:40114.22,CAP_REPLACE:46180.27,CAP_TI:34635.2,CAP_LC:17317.6,CAP_EX:17317.6,REV_GROSS:2066007.36,EGI:1956791.11,TOTAL_OPEX:802284.36,NOI:1154506.76,TOTAL_CAP:115450.68,NCF:1039056.08,LT_DEBT:8880821.19,FIXED_ASSETS:19241779.25,CRE_DSCR:0.13,DEBT_YIELD:0.13,CAP_RATE:0.06,OER:0.41;REV_REIMB:229354.12,REV_OTHER:28669.27,VAC_CREDIT:95564.22,CONCESS:19112.84,EXP_TAX:294839.5,EXP_INS:84239.86,EXP_UTIL:168479.71,EXP_MAINT:126359.79,EXP_MGMT:126359.79,EXP_GA:42119.93,CAP_REPLACE:48489.28,CAP_TI:36366.96,CAP_LC:18183.48,CAP_EX:18183.48,REV_GROSS:2169307.73,EGI:2054630.67,TOTAL_OPEX:842398.57,NOI:1212232.09,TOTAL_CAP:121223.21,NCF:1091008.88,LT_DEBT:9324862.25,FIXED_ASSETS:20203868.21,CRE_DSCR:0.13,DEBT_YIELD:0.13,CAP_RATE:0.06,OER:0.41|Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 107^780116.06^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 207^572085.11^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 307^381390.07^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 107^819121.86^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 207^600689.36^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 307^400459.58^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 107^860077.95^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 207^630723.83^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 307^420482.55^Suite 300^5,200 sq ft^2027-09-30',
    'Brookstone Exchange|Brookstone Exchange - CRE Rent Roll & NOI|REV_REIMB:245476.52,REV_OTHER:30684.56,VAC_CREDIT:102281.88,CONCESS:20456.38,EXP_TAX:246294.77,EXP_INS:70369.94,EXP_UTIL:140739.87,EXP_MAINT:105554.9,EXP_MGMT:105554.9,EXP_GA:35184.97,CAP_REPLACE:59814.45,CAP_TI:44860.83,CAP_LC:22430.42,CAP_EX:22430.42,REV_GROSS:2321798.75,EGI:2199060.49,TOTAL_OPEX:703699.36,NOI:1495361.13,TOTAL_CAP:149536.11,NCF:1345825.02,LT_DEBT:14953611.3,FIXED_ASSETS:21362301.86,CRE_DSCR:0.1,DEBT_YIELD:0.1,CAP_RATE:0.07,OER:0.32;REV_REIMB:257750.35,REV_OTHER:32218.79,VAC_CREDIT:107395.98,CONCESS:21479.2,EXP_TAX:258609.51,EXP_INS:73888.43,EXP_UTIL:147776.86,EXP_MAINT:110832.65,EXP_MGMT:110832.65,EXP_GA:36944.22,CAP_REPLACE:62805.17,CAP_TI:47103.88,CAP_LC:23551.94,CAP_EX:23551.94,REV_GROSS:2437888.68,EGI:2309013.51,TOTAL_OPEX:738884.32,NOI:1570129.19,TOTAL_CAP:157012.92,NCF:1413116.27,LT_DEBT:15701291.87,FIXED_ASSETS:22430416.96,CRE_DSCR:0.1,DEBT_YIELD:0.1,CAP_RATE:0.07,OER:0.32;REV_REIMB:270637.86,REV_OTHER:33829.73,VAC_CREDIT:112765.78,CONCESS:22553.16,EXP_TAX:271539.99,EXP_INS:77582.85,EXP_UTIL:155165.71,EXP_MAINT:116374.28,EXP_MGMT:116374.28,EXP_GA:38791.43,CAP_REPLACE:65945.43,CAP_TI:49459.07,CAP_LC:24729.53,CAP_EX:24729.53,REV_GROSS:2559783.12,EGI:2424464.19,TOTAL_OPEX:775828.54,NOI:1648635.65,TOTAL_CAP:164863.56,NCF:1483772.08,LT_DEBT:16486356.46,FIXED_ASSETS:23551937.8,CRE_DSCR:0.1,DEBT_YIELD:0.1,CAP_RATE:0.07,OER:0.32|Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 108^920536.95^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 208^675060.43^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 308^450040.29^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 108^966563.79^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 208^708813.45^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 308^472542.3^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 108^1014891.98^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 208^744254.12^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 308^496169.41^Suite 300^5,200 sq ft^2027-09-30',
    'Meadowgate Crossing|Meadowgate Crossing - CRE Rent Roll & NOI|REV_REIMB:289662.29,REV_OTHER:36207.79,VAC_CREDIT:120692.62,CONCESS:24138.52,EXP_TAX:317874.19,EXP_INS:90821.2,EXP_UTIL:181642.4,EXP_MAINT:136231.8,EXP_MGMT:136231.8,EXP_GA:45410.6,CAP_REPLACE:67467.18,CAP_TI:50600.38,CAP_LC:25300.19,CAP_EX:25300.19,REV_GROSS:2739722.52,EGI:2594891.37,TOTAL_OPEX:908211.98,NOI:1686679.39,TOTAL_CAP:168667.94,NCF:1518011.45,LT_DEBT:15333449.02,FIXED_ASSETS:33733587.85,CRE_DSCR:0.11,DEBT_YIELD:0.11,CAP_RATE:0.05,OER:0.35;REV_REIMB:304145.41,REV_OTHER:38018.18,VAC_CREDIT:126727.25,CONCESS:25345.45,EXP_TAX:333767.9,EXP_INS:95362.26,EXP_UTIL:190724.52,EXP_MAINT:143043.39,EXP_MGMT:143043.39,EXP_GA:47681.13,CAP_REPLACE:70840.53,CAP_TI:53130.4,CAP_LC:26565.2,CAP_EX:26565.2,REV_GROSS:2876708.65,EGI:2724635.94,TOTAL_OPEX:953622.58,NOI:1771013.36,TOTAL_CAP:177101.34,NCF:1593912.03,LT_DEBT:16100121.48,FIXED_ASSETS:35420267.25,CRE_DSCR:0.11,DEBT_YIELD:0.11,CAP_RATE:0.05,OER:0.35;REV_REIMB:319352.68,REV_OTHER:39919.08,VAC_CREDIT:133063.62,CONCESS:26612.72,EXP_TAX:350456.3,EXP_INS:100130.37,EXP_UTIL:200260.74,EXP_MAINT:150195.56,EXP_MGMT:150195.56,EXP_GA:50065.19,CAP_REPLACE:74382.56,CAP_TI:55786.92,CAP_LC:27893.46,CAP_EX:27893.46,REV_GROSS:3020544.08,EGI:2860867.74,TOTAL_OPEX:1001303.71,NOI:1859564.03,TOTAL_CAP:185956.4,NCF:1673607.63,LT_DEBT:16905127.55,FIXED_ASSETS:37191280.61,CRE_DSCR:0.11,DEBT_YIELD:0.11,CAP_RATE:0.05,OER:0.35|Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 109^1086233.6^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 209^796571.31^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 309^531047.54^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 109^1140545.28^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 209^836399.87^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 309^557599.91^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 109^1197572.54^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 209^878219.86^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 309^585479.91^Suite 300^5,200 sq ft^2027-09-30'
};

List<Schema.Location> locationsToInsert = new List<Schema.Location>();
List<String> labels = new List<String>();
List<List<String>> periodStrsPerSubject = new List<List<String>>();
List<List<String>> detailStrsPerSubject = new List<List<String>>();
for (String line : SUBJECT_DATA) {
    List<String> parts = line.split('\\|', 4);
    locationsToInsert.add(new Schema.Location(Name = parts[0]));
    labels.add(parts[1]);
    periodStrsPerSubject.add(parts[2].split(';'));
    detailStrsPerSubject.add(parts[3].split(';'));
}
insert locationsToInsert;
System.debug('Inserted ' + locationsToInsert.size() + ' CRE NOI locations.');

List<Financial_Spread__c> spreadsToInsert = new List<Financial_Spread__c>();
for (Integer i = 0; i < locationsToInsert.size(); i++) {
    spreadsToInsert.add(new Financial_Spread__c(Location__c = locationsToInsert[i].Id, Spread_Label__c = labels[i], Statement_Category__c = 'CRE_NOI', Status__c = 'Draft'));
}
insert spreadsToInsert;
System.debug('Inserted ' + spreadsToInsert.size() + ' CRE NOI spreads.');

List<String> periodLabels = new List<String>{'FY2024', 'FY2025', 'FY2026'};
List<Date> periodDates = new List<Date>{Date.valueOf('2024-12-31'), Date.valueOf('2025-12-31'), Date.valueOf('2026-12-31')};
List<Financial_Period__c> periodsToInsert = new List<Financial_Period__c>();
for (Integer s = 0; s < spreadsToInsert.size(); s++) {
    for (Integer p = 0; p < 3; p++) {
        periodsToInsert.add(new Financial_Period__c(Financial_Spread__c = spreadsToInsert[s].Id, Period_Label__c = periodLabels[p], Period_End_Date__c = periodDates[p], Period_Type__c = 'Historical', Sequence__c = p + 1, Scenario__c = 'Base'));
    }
}
insert periodsToInsert;
System.debug('Inserted ' + periodsToInsert.size() + ' CRE NOI periods.');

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
System.debug('Inserted ' + valuesToInsert.size() + ' CRE NOI line values.');

List<Financial_Detail_Item__c> detailItemsToInsert = new List<Financial_Detail_Item__c>();
for (Integer s = 0; s < detailStrsPerSubject.size(); s++) {
    for (Integer p = 0; p < 3; p++) {
        Id periodId = periodsToInsert[s * 3 + p].Id;
        String periodItemsStr = detailStrsPerSubject[s][p];
        if (String.isBlank(periodItemsStr)) continue;
        for (String itemStr : periodItemsStr.split('~')) {
            List<String> f = itemStr.split('\\^');
            detailItemsToInsert.add(new Financial_Detail_Item__c(
                Financial_Period__c = periodId, Detail_Type__c = f[0], Target_Line_Item_Code__c = f[1],
                Item_Name__c = f[2], Amount__c = Decimal.valueOf(f[3]),
                Detail_1__c = (f.size() > 4 && String.isNotBlank(f[4])) ? f[4] : null,
                Detail_2__c = (f.size() > 5 && String.isNotBlank(f[5])) ? f[5] : null,
                Detail_3__c = (f.size() > 6 && String.isNotBlank(f[6])) ? f[6] : null));
        }
    }
}
insert detailItemsToInsert;
System.debug('Inserted ' + detailItemsToInsert.size() + ' CRE NOI tenant detail items.');

List<Financial_Line_Value__c> checkRows = [SELECT Line_Item_Code__c, Value__c FROM Financial_Line_Value__c WHERE Financial_Period__c = :periodsToInsert[2].Id AND Line_Item_Code__c IN ('NOI','CAP_RATE','DEBT_YIELD','OER')];
for (Financial_Line_Value__c r : checkRows) { System.debug('CHECK ' + r.Line_Item_Code__c + ' = ' + r.Value__c); }