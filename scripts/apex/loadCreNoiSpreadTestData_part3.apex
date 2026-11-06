/**
 * One-time bulk test-data loader -- CRE_NOI, chunk part3 (5 spreads x 3 periods).
 * NOT idempotent. REV_GPR is detail-aggregated (written as 3
 * Financial_Detail_Item__c Rent_Roll_Tenant rows per period, never a plain
 * line value). LT_DEBT/FIXED_ASSETS are written even though no Balance
 * Sheet grid renders for a Location subject, so KeyRatios' 4 CRE-specific
 * ratios resolve (cross-statement references only need a value to exist
 * for that code+period, not a visible grid).
 * Run: sf apex run --file scripts/apex/loadCreNoiSpreadTestData_part3.apex --target-org my-org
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
    'Parkview Corporate Center|Parkview Corporate Center - CRE Rent Roll & NOI|REV_REIMB:341801.51,REV_OTHER:42725.19,VAC_CREDIT:142417.29,CONCESS:28483.46,EXP_TAX:407242.25,EXP_INS:116354.93,EXP_UTIL:232709.86,EXP_MAINT:174532.39,EXP_MGMT:174532.39,EXP_GA:58177.46,CAP_REPLACE:75936.9,CAP_TI:56952.68,CAP_LC:28476.34,CAP_EX:28476.34,REV_GROSS:3232872.57,EGI:3061971.82,TOTAL_OPEX:1163549.29,NOI:1898422.53,TOTAL_CAP:189842.25,NCF:1708580.28,LT_DEBT:15820187.74,FIXED_ASSETS:31640375.48,CRE_DSCR:0.12,DEBT_YIELD:0.12,CAP_RATE:0.06,OER:0.38;REV_REIMB:358891.58,REV_OTHER:44861.45,VAC_CREDIT:149538.16,CONCESS:29907.63,EXP_TAX:427604.36,EXP_INS:122172.68,EXP_UTIL:244345.35,EXP_MAINT:183259.01,EXP_MGMT:183259.01,EXP_GA:61086.34,CAP_REPLACE:79733.75,CAP_TI:59800.31,CAP_LC:29900.15,CAP_EX:29900.15,REV_GROSS:3394516.2,EGI:3215070.41,TOTAL_OPEX:1221726.76,NOI:1993343.66,TOTAL_CAP:199334.37,NCF:1794009.29,LT_DEBT:16611197.13,FIXED_ASSETS:33222394.25,CRE_DSCR:0.12,DEBT_YIELD:0.12,CAP_RATE:0.06,OER:0.38;REV_REIMB:376836.16,REV_OTHER:47104.52,VAC_CREDIT:157015.07,CONCESS:31403.01,EXP_TAX:448984.58,EXP_INS:128281.31,EXP_UTIL:256562.62,EXP_MAINT:192421.96,EXP_MGMT:192421.96,EXP_GA:64140.65,CAP_REPLACE:83720.43,CAP_TI:62790.33,CAP_LC:31395.16,CAP_EX:31395.16,REV_GROSS:3564242.01,EGI:3375823.93,TOTAL_OPEX:1282813.09,NOI:2093010.84,TOTAL_CAP:209301.08,NCF:1883709.75,LT_DEBT:17441756.98,FIXED_ASSETS:34883513.97,CRE_DSCR:0.12,DEBT_YIELD:0.12,CAP_RATE:0.06,OER:0.38|Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 110^1281755.65^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 210^939954.14^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 310^626636.09^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 110^1345843.43^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 210^986951.85^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 310^657967.9^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 110^1413135.6^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 210^1036299.44^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 310^690866.29^Suite 300^5,200 sq ft^2027-09-30',
    'Ridgeline Office Plaza|Ridgeline Office Plaza - CRE Rent Roll & NOI|REV_REIMB:403325.78,REV_OTHER:50415.72,VAC_CREDIT:168052.41,CONCESS:33610.48,EXP_TAX:518483.69,EXP_INS:148138.2,EXP_UTIL:296276.39,EXP_MAINT:222207.3,EXP_MGMT:222207.3,EXP_GA:74069.1,CAP_REPLACE:85269.79,CAP_TI:63952.34,CAP_LC:31976.17,CAP_EX:31976.17,REV_GROSS:3814789.64,EGI:3613126.75,TOTAL_OPEX:1481381.97,NOI:2131744.78,TOTAL_CAP:213174.48,NCF:1918570.3,LT_DEBT:16398036.78,FIXED_ASSETS:30453496.88,CRE_DSCR:0.13,DEBT_YIELD:0.13,CAP_RATE:0.07,OER:0.41;REV_REIMB:423492.07,REV_OTHER:52936.51,VAC_CREDIT:176455.03,CONCESS:35291.01,EXP_TAX:544407.87,EXP_INS:155545.11,EXP_UTIL:311090.21,EXP_MAINT:233317.66,EXP_MGMT:233317.66,EXP_GA:77772.55,CAP_REPLACE:89533.28,CAP_TI:67149.96,CAP_LC:33574.98,CAP_EX:33574.98,REV_GROSS:4005529.12,EGI:3793783.09,TOTAL_OPEX:1555451.07,NOI:2238332.02,TOTAL_CAP:223833.2,NCF:2014498.82,LT_DEBT:17217938.62,FIXED_ASSETS:31976171.72,CRE_DSCR:0.13,DEBT_YIELD:0.13,CAP_RATE:0.07,OER:0.41;REV_REIMB:444666.67,REV_OTHER:55583.33,VAC_CREDIT:185277.78,CONCESS:37055.56,EXP_TAX:571628.27,EXP_INS:163322.36,EXP_UTIL:326644.72,EXP_MAINT:244983.54,EXP_MGMT:244983.54,EXP_GA:81661.18,CAP_REPLACE:94009.94,CAP_TI:70507.46,CAP_LC:35253.73,CAP_EX:35253.73,REV_GROSS:4205805.57,EGI:3983472.24,TOTAL_OPEX:1633223.62,NOI:2350248.62,TOTAL_CAP:235024.86,NCF:2115223.76,LT_DEBT:18078835.55,FIXED_ASSETS:33574980.31,CRE_DSCR:0.13,DEBT_YIELD:0.13,CAP_RATE:0.07,OER:0.41|Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 111^1512471.66^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 211^1109145.89^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 311^739430.59^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 111^1588095.25^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 211^1164603.18^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 311^776402.12^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 111^1667500.01^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 211^1222833.34^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 311^815222.23^Suite 300^5,200 sq ft^2027-09-30',
    'Fairlane Business Park|Fairlane Business Park - CRE Rent Roll & NOI|REV_REIMB:475924.42,REV_OTHER:59490.55,VAC_CREDIT:198301.84,CONCESS:39660.37,EXP_TAX:477510.83,EXP_INS:136431.67,EXP_UTIL:272863.33,EXP_MAINT:204647.5,EXP_MGMT:204647.5,EXP_GA:68215.83,CAP_REPLACE:115966.92,CAP_TI:86975.19,CAP_LC:43487.59,CAP_EX:43487.59,REV_GROSS:4501451.77,EGI:4263489.56,TOTAL_OPEX:1364316.66,NOI:2899172.9,TOTAL_CAP:289917.29,NCF:2609255.61,LT_DEBT:28991729.03,FIXED_ASSETS:57983458.06,CRE_DSCR:0.1,DEBT_YIELD:0.1,CAP_RATE:0.05,OER:0.32;REV_REIMB:499720.64,REV_OTHER:62465.08,VAC_CREDIT:208216.93,CONCESS:41643.39,EXP_TAX:501386.37,EXP_INS:143253.25,EXP_UTIL:286506.5,EXP_MAINT:214879.87,EXP_MGMT:214879.87,EXP_GA:71626.62,CAP_REPLACE:121765.26,CAP_TI:91323.95,CAP_LC:45661.97,CAP_EX:45661.97,REV_GROSS:4726524.36,EGI:4476664.04,TOTAL_OPEX:1432532.49,NOI:3044131.55,TOTAL_CAP:304413.15,NCF:2739718.39,LT_DEBT:30441315.48,FIXED_ASSETS:60882630.96,CRE_DSCR:0.1,DEBT_YIELD:0.1,CAP_RATE:0.05,OER:0.32;REV_REIMB:524706.67,REV_OTHER:65588.33,VAC_CREDIT:218627.78,CONCESS:43725.56,EXP_TAX:526455.69,EXP_INS:150415.91,EXP_UTIL:300831.82,EXP_MAINT:225623.87,EXP_MGMT:225623.87,EXP_GA:75207.96,CAP_REPLACE:127853.53,CAP_TI:95890.14,CAP_LC:47945.07,CAP_EX:47945.07,REV_GROSS:4962850.58,EGI:4700497.24,TOTAL_OPEX:1504159.12,NOI:3196338.13,TOTAL_CAP:319633.81,NCF:2876704.31,LT_DEBT:31963381.25,FIXED_ASSETS:63926762.51,CRE_DSCR:0.1,DEBT_YIELD:0.1,CAP_RATE:0.05,OER:0.32|Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 112^1784716.56^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 212^1308792.14^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 312^872528.1^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 112^1873952.39^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 212^1374231.75^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 312^916154.5^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 112^1967650.01^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 212^1442943.34^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 312^961962.23^Suite 300^5,200 sq ft^2027-09-30',
    'Millbrook Commons|Millbrook Commons - CRE Rent Roll & NOI|REV_REIMB:561590.81,REV_OTHER:70198.85,VAC_CREDIT:233996.17,CONCESS:46799.23,EXP_TAX:616287.42,EXP_INS:176082.12,EXP_UTIL:352164.24,EXP_MAINT:264123.18,EXP_MGMT:264123.18,EXP_GA:88041.06,CAP_REPLACE:130803.86,CAP_TI:98102.89,CAP_LC:49051.45,CAP_EX:49051.45,REV_GROSS:5311713.09,EGI:5030917.68,TOTAL_OPEX:1760821.19,NOI:3270096.49,TOTAL_CAP:327009.65,NCF:2943086.85,LT_DEBT:29728149.95,FIXED_ASSETS:54501608.25,CRE_DSCR:0.11,DEBT_YIELD:0.11,CAP_RATE:0.06,OER:0.35;REV_REIMB:589670.35,REV_OTHER:73708.79,VAC_CREDIT:245695.98,CONCESS:49139.2,EXP_TAX:647101.79,EXP_INS:184886.22,EXP_UTIL:369772.45,EXP_MAINT:277329.34,EXP_MGMT:277329.34,EXP_GA:92443.11,CAP_REPLACE:137344.05,CAP_TI:103008.04,CAP_LC:51504.02,CAP_EX:51504.02,REV_GROSS:5577298.74,EGI:5282463.57,TOTAL_OPEX:1848862.25,NOI:3433601.32,TOTAL_CAP:343360.13,NCF:3090241.19,LT_DEBT:31214557.45,FIXED_ASSETS:57226688.66,CRE_DSCR:0.11,DEBT_YIELD:0.11,CAP_RATE:0.06,OER:0.35;REV_REIMB:619153.87,REV_OTHER:77394.23,VAC_CREDIT:257980.78,CONCESS:51596.16,EXP_TAX:679456.88,EXP_INS:194130.54,EXP_UTIL:388261.07,EXP_MAINT:291195.8,EXP_MGMT:291195.8,EXP_GA:97065.27,CAP_REPLACE:144211.26,CAP_TI:108158.44,CAP_LC:54079.22,CAP_EX:54079.22,REV_GROSS:5856163.68,EGI:5546586.75,TOTAL_OPEX:1941305.36,NOI:3605281.39,TOTAL_CAP:360528.14,NCF:3244753.25,LT_DEBT:32775285.32,FIXED_ASSETS:60088023.09,CRE_DSCR:0.11,DEBT_YIELD:0.11,CAP_RATE:0.06,OER:0.35|Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 113^2105965.54^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 213^1544374.73^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 313^1029583.15^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 113^2211263.82^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 213^1621593.47^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 313^1081062.31^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 113^2321827.01^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 213^1702673.14^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 313^1135115.43^Suite 300^5,200 sq ft^2027-09-30',
    'Ashford Tower|Ashford Tower - CRE Rent Roll & NOI|REV_REIMB:662677.16,REV_OTHER:82834.64,VAC_CREDIT:276115.48,CONCESS:55223.1,EXP_TAX:789552.22,EXP_INS:225586.35,EXP_UTIL:451172.7,EXP_MAINT:338379.52,EXP_MGMT:338379.52,EXP_GA:112793.17,CAP_REPLACE:147224.78,CAP_TI:110418.58,CAP_LC:55209.29,CAP_EX:55209.29,REV_GROSS:6267821.45,EGI:5936482.87,TOTAL_OPEX:2255863.49,NOI:3680619.38,TOTAL_CAP:368061.94,NCF:3312557.44,LT_DEBT:30671828.15,FIXED_ASSETS:52580276.83,CRE_DSCR:0.12,DEBT_YIELD:0.12,CAP_RATE:0.07,OER:0.38;REV_REIMB:695811.02,REV_OTHER:86976.38,VAC_CREDIT:289921.26,CONCESS:57984.25,EXP_TAX:829029.83,EXP_INS:236865.67,EXP_UTIL:473731.33,EXP_MAINT:355298.5,EXP_MGMT:355298.5,EXP_GA:118432.83,CAP_REPLACE:154586.01,CAP_TI:115939.51,CAP_LC:57969.76,CAP_EX:57969.76,REV_GROSS:6581212.52,EGI:6233307.01,TOTAL_OPEX:2368656.66,NOI:3864650.35,TOTAL_CAP:386465.03,NCF:3478185.31,LT_DEBT:32205419.56,FIXED_ASSETS:55209290.67,CRE_DSCR:0.12,DEBT_YIELD:0.12,CAP_RATE:0.07,OER:0.38;REV_REIMB:730601.57,REV_OTHER:91325.2,VAC_CREDIT:304417.32,CONCESS:60883.46,EXP_TAX:870481.32,EXP_INS:248708.95,EXP_UTIL:497417.9,EXP_MAINT:373063.42,EXP_MGMT:373063.42,EXP_GA:124354.47,CAP_REPLACE:162315.31,CAP_TI:121736.49,CAP_LC:60868.24,CAP_EX:60868.24,REV_GROSS:6910273.14,EGI:6544972.36,TOTAL_OPEX:2487089.5,NOI:4057882.86,TOTAL_CAP:405788.29,NCF:3652094.58,LT_DEBT:33815690.53,FIXED_ASSETS:57969755.2,CRE_DSCR:0.12,DEBT_YIELD:0.12,CAP_RATE:0.07,OER:0.38|Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 114^2485039.34^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 214^1822362.18^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 314^1214908.12^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 114^2609291.31^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 214^1913480.29^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 314^1275653.53^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 114^2739755.87^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 214^2009154.31^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 314^1339436.2^Suite 300^5,200 sq ft^2027-09-30'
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