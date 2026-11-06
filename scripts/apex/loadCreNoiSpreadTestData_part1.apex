/**
 * One-time bulk test-data loader -- CRE_NOI, chunk part1 (5 spreads x 3 periods).
 * NOT idempotent. REV_GPR is detail-aggregated (written as 3
 * Financial_Detail_Item__c Rent_Roll_Tenant rows per period, never a plain
 * line value). LT_DEBT/FIXED_ASSETS are written even though no Balance
 * Sheet grid renders for a Location subject, so KeyRatios' 4 CRE-specific
 * ratios resolve (cross-statement references only need a value to exist
 * for that code+period, not a visible grid).
 * Run: sf apex run --file scripts/apex/loadCreNoiSpreadTestData_part1.apex --target-org my-org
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
    'Harborview Corporate Center|Harborview Corporate Center - CRE Rent Roll & NOI|REV_REIMB:65306.12,REV_OTHER:8163.27,VAC_CREDIT:27210.88,CONCESS:5442.18,EXP_TAX:65523.81,EXP_INS:18721.09,EXP_UTIL:37442.18,EXP_MAINT:28081.63,EXP_MGMT:28081.63,EXP_GA:9360.54,CAP_REPLACE:15912.93,CAP_TI:11934.69,CAP_LC:5967.35,CAP_EX:5967.35,REV_GROSS:617687.07,EGI:585034.01,TOTAL_OPEX:187210.88,NOI:397823.13,TOTAL_CAP:39782.31,NCF:358040.82,LT_DEBT:3978231.29,FIXED_ASSETS:7956462.59,CRE_DSCR:0.1,DEBT_YIELD:0.1,CAP_RATE:0.05,OER:0.32;REV_REIMB:68571.43,REV_OTHER:8571.43,VAC_CREDIT:28571.43,CONCESS:5714.29,EXP_TAX:68800.0,EXP_INS:19657.14,EXP_UTIL:39314.29,EXP_MAINT:29485.71,EXP_MGMT:29485.71,EXP_GA:9828.57,CAP_REPLACE:16708.57,CAP_TI:12531.43,CAP_LC:6265.71,CAP_EX:6265.71,REV_GROSS:648571.43,EGI:614285.71,TOTAL_OPEX:196571.43,NOI:417714.29,TOTAL_CAP:41771.43,NCF:375942.86,LT_DEBT:4177142.86,FIXED_ASSETS:8354285.71,CRE_DSCR:0.1,DEBT_YIELD:0.1,CAP_RATE:0.05,OER:0.32;REV_REIMB:72000.0,REV_OTHER:9000.0,VAC_CREDIT:30000.0,CONCESS:6000.0,EXP_TAX:72240.0,EXP_INS:20640.0,EXP_UTIL:41280.0,EXP_MAINT:30960.0,EXP_MGMT:30960.0,EXP_GA:10320.0,CAP_REPLACE:17544.0,CAP_TI:13158.0,CAP_LC:6579.0,CAP_EX:6579.0,REV_GROSS:681000.0,EGI:645000.0,TOTAL_OPEX:206400.0,NOI:438600.0,TOTAL_CAP:43860.0,NCF:394740.0,LT_DEBT:4386000.0,FIXED_ASSETS:8772000.0,CRE_DSCR:0.1,DEBT_YIELD:0.1,CAP_RATE:0.05,OER:0.32|Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 100^244897.96^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 200^179591.84^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 300^119727.89^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 100^257142.86^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 200^188571.43^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 300^125714.29^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 100^270000.0^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 200^198000.0^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 300^132000.0^Suite 300^5,200 sq ft^2027-09-30',
    'Riverbend Office Plaza|Riverbend Office Plaza - CRE Rent Roll & NOI|REV_REIMB:77061.22,REV_OTHER:9632.65,VAC_CREDIT:32108.84,CONCESS:6421.77,EXP_TAX:84566.67,EXP_INS:24161.9,EXP_UTIL:48323.81,EXP_MAINT:36242.86,EXP_MGMT:36242.86,EXP_GA:12080.95,CAP_REPLACE:17948.84,CAP_TI:13461.63,CAP_LC:6730.82,CAP_EX:6730.82,REV_GROSS:728870.75,EGI:690340.14,TOTAL_OPEX:241619.05,NOI:448721.09,TOTAL_CAP:44872.11,NCF:403848.98,LT_DEBT:4079282.62,FIXED_ASSETS:7478684.81,CRE_DSCR:0.11,DEBT_YIELD:0.11,CAP_RATE:0.06,OER:0.35;REV_REIMB:80914.29,REV_OTHER:10114.29,VAC_CREDIT:33714.29,CONCESS:6742.86,EXP_TAX:88795.0,EXP_INS:25370.0,EXP_UTIL:50740.0,EXP_MAINT:38055.0,EXP_MGMT:38055.0,EXP_GA:12685.0,CAP_REPLACE:18846.29,CAP_TI:14134.71,CAP_LC:7067.36,CAP_EX:7067.36,REV_GROSS:765314.29,EGI:724857.14,TOTAL_OPEX:253700.0,NOI:471157.14,TOTAL_CAP:47115.71,NCF:424041.43,LT_DEBT:4283246.75,FIXED_ASSETS:7852619.05,CRE_DSCR:0.11,DEBT_YIELD:0.11,CAP_RATE:0.06,OER:0.35;REV_REIMB:84960.0,REV_OTHER:10620.0,VAC_CREDIT:35400.0,CONCESS:7080.0,EXP_TAX:93234.75,EXP_INS:26638.5,EXP_UTIL:53277.0,EXP_MAINT:39957.75,EXP_MGMT:39957.75,EXP_GA:13319.25,CAP_REPLACE:19788.6,CAP_TI:14841.45,CAP_LC:7420.73,CAP_EX:7420.73,REV_GROSS:803580.0,EGI:761100.0,TOTAL_OPEX:266385.0,NOI:494715.0,TOTAL_CAP:49471.5,NCF:445243.5,LT_DEBT:4497409.09,FIXED_ASSETS:8245250.0,CRE_DSCR:0.11,DEBT_YIELD:0.11,CAP_RATE:0.06,OER:0.35|Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 101^288979.59^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 201^211918.37^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 301^141278.91^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 101^303428.57^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 201^222514.29^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 301^148342.86^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 101^318600.0^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 201^233640.0^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 301^155760.0^Suite 300^5,200 sq ft^2027-09-30',
    'Oakmont Business Park|Oakmont Business Park - CRE Rent Roll & NOI|REV_REIMB:90932.24,REV_OTHER:11366.53,VAC_CREDIT:37888.44,CONCESS:7577.69,EXP_TAX:108341.98,EXP_INS:30954.85,EXP_UTIL:61909.7,EXP_MAINT:46432.28,EXP_MGMT:46432.28,EXP_GA:15477.43,CAP_REPLACE:20202.11,CAP_TI:15151.59,CAP_LC:7575.79,CAP_EX:7575.79,REV_GROSS:860067.48,EGI:814601.36,TOTAL_OPEX:309548.52,NOI:505052.84,TOTAL_CAP:50505.28,NCF:454547.56,LT_DEBT:4208773.7,FIXED_ASSETS:7215040.62,CRE_DSCR:0.12,DEBT_YIELD:0.12,CAP_RATE:0.07,OER:0.38;REV_REIMB:95478.86,REV_OTHER:11934.86,VAC_CREDIT:39782.86,CONCESS:7956.57,EXP_TAX:113759.08,EXP_INS:32502.59,EXP_UTIL:65005.19,EXP_MAINT:48753.89,EXP_MGMT:48753.89,EXP_GA:16251.3,CAP_REPLACE:21212.22,CAP_TI:15909.16,CAP_LC:7954.58,CAP_EX:7954.58,REV_GROSS:903070.86,EGI:855331.43,TOTAL_OPEX:325025.94,NOI:530305.49,TOTAL_CAP:53030.55,NCF:477274.94,LT_DEBT:4419212.38,FIXED_ASSETS:7575792.65,CRE_DSCR:0.12,DEBT_YIELD:0.12,CAP_RATE:0.07,OER:0.38;REV_REIMB:100252.8,REV_OTHER:12531.6,VAC_CREDIT:41772.0,CONCESS:8354.4,EXP_TAX:119447.03,EXP_INS:34127.72,EXP_UTIL:68255.45,EXP_MAINT:51191.59,EXP_MGMT:51191.59,EXP_GA:17063.86,CAP_REPLACE:22272.83,CAP_TI:16704.62,CAP_LC:8352.31,CAP_EX:8352.31,REV_GROSS:948224.4,EGI:898098.0,TOTAL_OPEX:341277.24,NOI:556820.76,TOTAL_CAP:55682.08,NCF:501138.68,LT_DEBT:4640173.0,FIXED_ASSETS:7954582.29,CRE_DSCR:0.12,DEBT_YIELD:0.12,CAP_RATE:0.07,OER:0.38|Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 102^340995.92^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 202^250063.67^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 302^166709.12^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 102^358045.71^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 202^262566.86^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 302^175044.57^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 102^375948.0^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 202^275695.2^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 302^183796.8^Suite 300^5,200 sq ft^2027-09-30',
    'Westfield Commons|Westfield Commons - CRE Rent Roll & NOI|REV_REIMB:107300.05,REV_OTHER:13412.51,VAC_CREDIT:44708.35,CONCESS:8941.67,EXP_TAX:137936.45,EXP_INS:39410.41,EXP_UTIL:78820.83,EXP_MAINT:59115.62,EXP_MGMT:59115.62,EXP_GA:19705.21,CAP_REPLACE:22685.02,CAP_TI:17013.76,CAP_LC:8506.88,CAP_EX:8506.88,REV_GROSS:1014879.63,EGI:961229.61,TOTAL_OPEX:394104.14,NOI:567125.47,TOTAL_CAP:56712.55,NCF:510412.92,LT_DEBT:4362503.59,FIXED_ASSETS:11342509.34,CRE_DSCR:0.13,DEBT_YIELD:0.13,CAP_RATE:0.05,OER:0.41;REV_REIMB:112665.05,REV_OTHER:14083.13,VAC_CREDIT:46943.77,CONCESS:9388.75,EXP_TAX:144833.27,EXP_INS:41380.93,EXP_UTIL:82761.87,EXP_MAINT:62071.4,EXP_MGMT:62071.4,EXP_GA:20690.47,CAP_REPLACE:23819.27,CAP_TI:17864.45,CAP_LC:8932.23,CAP_EX:8932.23,REV_GROSS:1065623.61,EGI:1009291.09,TOTAL_OPEX:413809.35,NOI:595481.74,TOTAL_CAP:59548.17,NCF:535933.57,LT_DEBT:4580628.77,FIXED_ASSETS:11909634.81,CRE_DSCR:0.13,DEBT_YIELD:0.13,CAP_RATE:0.05,OER:0.41;REV_REIMB:118298.3,REV_OTHER:14787.29,VAC_CREDIT:49290.96,CONCESS:9858.19,EXP_TAX:152074.93,EXP_INS:43449.98,EXP_UTIL:86899.96,EXP_MAINT:65174.97,EXP_MGMT:65174.97,EXP_GA:21724.99,CAP_REPLACE:25010.23,CAP_TI:18757.67,CAP_LC:9378.84,CAP_EX:9378.84,REV_GROSS:1118904.79,EGI:1059755.64,TOTAL_OPEX:434499.81,NOI:625255.83,TOTAL_CAP:62525.58,NCF:562730.24,LT_DEBT:4809660.21,FIXED_ASSETS:12505116.55,CRE_DSCR:0.13,DEBT_YIELD:0.13,CAP_RATE:0.05,OER:0.41|Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 103^402375.18^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 203^295075.13^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 303^196716.76^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 103^422493.94^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 203^309828.89^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 303^206552.59^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 103^443618.64^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 203^325320.34^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 303^216880.22^Suite 300^5,200 sq ft^2027-09-30',
    'Cedarbrook Tower|Cedarbrook Tower - CRE Rent Roll & NOI|REV_REIMB:126614.06,REV_OTHER:15826.76,VAC_CREDIT:52755.86,CONCESS:10551.17,EXP_TAX:127036.1,EXP_INS:36296.03,EXP_UTIL:72592.06,EXP_MAINT:54444.04,EXP_MGMT:54444.04,EXP_GA:18148.01,CAP_REPLACE:30851.63,CAP_TI:23138.72,CAP_LC:11569.36,CAP_EX:11569.36,REV_GROSS:1197557.96,EGI:1134250.93,TOTAL_OPEX:362960.3,NOI:771290.64,TOTAL_CAP:77129.06,NCF:694161.57,LT_DEBT:7712906.35,FIXED_ASSETS:12854843.92,CRE_DSCR:0.1,DEBT_YIELD:0.1,CAP_RATE:0.06,OER:0.32;REV_REIMB:132944.76,REV_OTHER:16618.1,VAC_CREDIT:55393.65,CONCESS:11078.73,EXP_TAX:133387.91,EXP_INS:38110.83,EXP_UTIL:76221.66,EXP_MAINT:57166.25,EXP_MGMT:57166.25,EXP_GA:19055.42,CAP_REPLACE:32394.21,CAP_TI:24295.66,CAP_LC:12147.83,CAP_EX:12147.83,REV_GROSS:1257435.86,EGI:1190963.48,TOTAL_OPEX:381108.31,NOI:809855.17,TOTAL_CAP:80985.52,NCF:728869.65,LT_DEBT:8098551.67,FIXED_ASSETS:13497586.12,CRE_DSCR:0.1,DEBT_YIELD:0.1,CAP_RATE:0.06,OER:0.32;REV_REIMB:139592.0,REV_OTHER:17449.0,VAC_CREDIT:58163.33,CONCESS:11632.67,EXP_TAX:140057.31,EXP_INS:40016.37,EXP_UTIL:80032.75,EXP_MAINT:60024.56,EXP_MGMT:60024.56,EXP_GA:20008.19,CAP_REPLACE:34013.92,CAP_TI:25510.44,CAP_LC:12755.22,CAP_EX:12755.22,REV_GROSS:1320307.65,EGI:1250511.66,TOTAL_OPEX:400163.73,NOI:850347.93,TOTAL_CAP:85034.79,NCF:765313.13,LT_DEBT:8503479.26,FIXED_ASSETS:14172465.43,CRE_DSCR:0.1,DEBT_YIELD:0.1,CAP_RATE:0.06,OER:0.32|Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 104^474802.72^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 204^348188.66^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 304^232125.77^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 104^498542.85^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 204^365598.09^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 304^243732.06^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 104^523470.0^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 204^383878.0^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 304^255918.66^Suite 300^5,200 sq ft^2027-09-30'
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