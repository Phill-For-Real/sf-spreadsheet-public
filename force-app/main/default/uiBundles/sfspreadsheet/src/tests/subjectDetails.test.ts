import { describe, expect, it } from "vitest";
import { MockFinancialSpreadRepository } from "../data/repositories/MockFinancialSpreadRepository";

describe("MockFinancialSpreadRepository: getSubjectDetails", () => {
	it("returns Account details for a valid Account recordId", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 3 });
		const account = repo.accounts[1];

		const details = await repo.getSubjectDetails({ objectApiName: "Account", recordId: account.id });

		expect(details).not.toBeNull();
		expect(details).toMatchObject({
			objectApiName: "Account",
			recordId: account.id,
			displayName: account.name,
		});
		expect(details?.fields).toMatchObject({
			Industry: expect.any(String),
			Phone: expect.any(String),
			Website: expect.any(String),
			Owner: expect.any(String),
		});
	});

	it("returns null for a non-existent Account recordId", async () => {
		const repo = new MockFinancialSpreadRepository();
		const details = await repo.getSubjectDetails({ objectApiName: "Account", recordId: "001MOCKNONEXISTENT" });
		expect(details).toBeNull();
	});

	it("returns Contact details for a valid Contact recordId", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 2 });
		const contact = repo.contacts[0];

		const details = await repo.getSubjectDetails({ objectApiName: "Contact", recordId: contact.id });

		expect(details).not.toBeNull();
		expect(details).toMatchObject({
			objectApiName: "Contact",
			recordId: contact.id,
			displayName: `${contact.firstName} ${contact.lastName}`,
		});
		expect(details?.fields).toHaveProperty("Phone");
		expect(details?.fields).toHaveProperty("Email");
		expect(details?.fields).toHaveProperty("Account");
	});

	it("returns null for a non-existent Contact recordId", async () => {
		const repo = new MockFinancialSpreadRepository();
		const details = await repo.getSubjectDetails({ objectApiName: "Contact", recordId: "003MOCKNONEXISTENT" });
		expect(details).toBeNull();
	});

	it("returns Location placeholder for a Location recordId (not yet fully implemented)", async () => {
		const repo = new MockFinancialSpreadRepository();
		const locationId = "562MOCKTEST001AAA";

		const details = await repo.getSubjectDetails({ objectApiName: "Location", recordId: locationId });

		expect(details).not.toBeNull();
		expect(details).toMatchObject({
			objectApiName: "Location",
			recordId: locationId,
		});
		expect(details?.fields).toHaveProperty("Address");
	});

	it("returns null for an unknown object type", async () => {
		const repo = new MockFinancialSpreadRepository();
		const details = await repo.getSubjectDetails({ objectApiName: "UnknownObject", recordId: "001TEST" });
		expect(details).toBeNull();
	});

	it("Contact details include the linked Account name when available", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 1 });
		const contact = repo.contacts[0];
		const linkedAccount = repo.accounts.find((a) => a.id === contact.accountId);

		const details = await repo.getSubjectDetails({ objectApiName: "Contact", recordId: contact.id });

		expect(details?.fields.Account).toBe(linkedAccount?.name || null);
	});
});
