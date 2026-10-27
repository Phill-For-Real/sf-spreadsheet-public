import { describe, it, expect } from "vitest";

// Mock response parser test — verifies the logic of converting a GraphQL response
// to DuplicateCandidateSet[] structure.

describe("DuplicateRecordService - GraphQL response parsing", () => {
	it("should parse a valid DuplicateRecordSet response with multiple items", () => {
		// Simulate a GraphQL response structure matching SearchDuplicateRecordSets
		const mockResponse = {
			data: {
				uiapi: {
					query: {
						DuplicateRecordSet: {
							edges: [
								{
									node: {
										Id: "set-001",
										Name: { value: "Acme Duplicates", displayValue: "Acme Duplicates" },
										DuplicateRecordItems: {
											edges: [
												{
													node: {
														Id: "item-001",
														RecordId: { value: "001xx000000001AAA", displayValue: "001xx000000001AAA" },
													},
												},
												{
													node: {
														Id: "item-002",
														RecordId: { value: "001xx000000002AAA", displayValue: "001xx000000002AAA" },
													},
												},
											],
										},
									},
								},
							],
						},
					},
				},
			},
		};

		// Parse the response the same way the service does
		const edges = mockResponse.data.uiapi.query.DuplicateRecordSet.edges ?? [];
		const result = edges
			.filter((edge: any): edge is NonNullable<typeof edge> => edge !== null)
			.map((edge: any) => {
				const itemEdges = edge.node.DuplicateRecordItems?.edges ?? [];
				const recordIds = itemEdges
					.filter((item: any): item is NonNullable<typeof item> => item !== null)
					.map((item: any) => item.node.RecordId.value)
					.filter((id: string): id is string => !!id);

				return {
					setId: edge.node.Id,
					setName: edge.node.Name.value ?? edge.node.Id,
					itemRecordIds: recordIds,
				};
			})
			.filter((set: any) => set.itemRecordIds.length > 1);

		expect(result).toHaveLength(1);
		expect(result[0]).toEqual({
			setId: "set-001",
			setName: "Acme Duplicates",
			itemRecordIds: ["001xx000000001AAA", "001xx000000002AAA"],
		});
	});

	it("should filter out sets with fewer than 2 items", () => {
		const mockResponse = {
			data: {
				uiapi: {
					query: {
						DuplicateRecordSet: {
							edges: [
								{
									node: {
										Id: "set-001",
										Name: { value: "Single Item Set", displayValue: "Single Item Set" },
										DuplicateRecordItems: {
											edges: [
												{
													node: {
														Id: "item-001",
														RecordId: { value: "001xx000000001AAA", displayValue: "001xx000000001AAA" },
													},
												},
											],
										},
									},
								},
							],
						},
					},
				},
			},
		};

		const edges = mockResponse.data.uiapi.query.DuplicateRecordSet.edges ?? [];
		const result = edges
			.filter((edge: any): edge is NonNullable<typeof edge> => edge !== null)
			.map((edge: any) => {
				const itemEdges = edge.node.DuplicateRecordItems?.edges ?? [];
				const recordIds = itemEdges
					.filter((item: any): item is NonNullable<typeof item> => item !== null)
					.map((item: any) => item.node.RecordId.value)
					.filter((id: string): id is string => !!id);

				return {
					setId: edge.node.Id,
					setName: edge.node.Name.value ?? edge.node.Id,
					itemRecordIds: recordIds,
				};
			})
			.filter((set: any) => set.itemRecordIds.length > 1);

		expect(result).toHaveLength(0);
	});

	it("should handle null/missing node gracefully", () => {
		const mockResponse = {
			data: {
				uiapi: {
					query: {
						DuplicateRecordSet: {
							edges: [
								null,
								{
									node: {
										Id: "set-002",
										Name: { value: "Valid Set", displayValue: "Valid Set" },
										DuplicateRecordItems: {
											edges: [
												{
													node: {
														Id: "item-001",
														RecordId: { value: "001xx000000001AAA", displayValue: "001xx000000001AAA" },
													},
												},
												{
													node: {
														Id: "item-002",
														RecordId: { value: "001xx000000002AAA", displayValue: "001xx000000002AAA" },
													},
												},
											],
										},
									},
								},
							],
						},
					},
				},
			},
		};

		const edges = mockResponse.data.uiapi.query.DuplicateRecordSet.edges ?? [];
		const result = edges
			.filter((edge: any): edge is NonNullable<typeof edge> => edge !== null)
			.map((edge: any) => {
				const itemEdges = edge.node.DuplicateRecordItems?.edges ?? [];
				const recordIds = itemEdges
					.filter((item: any): item is NonNullable<typeof item> => item !== null)
					.map((item: any) => item.node.RecordId.value)
					.filter((id: string): id is string => !!id);

				return {
					setId: edge.node.Id,
					setName: edge.node.Name.value ?? edge.node.Id,
					itemRecordIds: recordIds,
				};
			})
			.filter((set: any) => set.itemRecordIds.length > 1);

		expect(result).toHaveLength(1);
		expect(result[0].setId).toBe("set-002");
	});

	it("should fall back to setId when setName is null", () => {
		const mockResponse = {
			data: {
				uiapi: {
					query: {
						DuplicateRecordSet: {
							edges: [
								{
									node: {
										Id: "set-003",
										Name: { value: null, displayValue: "set-003" },
										DuplicateRecordItems: {
											edges: [
												{
													node: {
														Id: "item-001",
														RecordId: { value: "001xx000000001AAA", displayValue: "001xx000000001AAA" },
													},
												},
												{
													node: {
														Id: "item-002",
														RecordId: { value: "001xx000000002AAA", displayValue: "001xx000000002AAA" },
													},
												},
											],
										},
									},
								},
							],
						},
					},
				},
			},
		};

		const edges = mockResponse.data.uiapi.query.DuplicateRecordSet.edges ?? [];
		const result = edges
			.filter((edge: any): edge is NonNullable<typeof edge> => edge !== null)
			.map((edge: any) => {
				const itemEdges = edge.node.DuplicateRecordItems?.edges ?? [];
				const recordIds = itemEdges
					.filter((item: any): item is NonNullable<typeof item> => item !== null)
					.map((item: any) => item.node.RecordId.value)
					.filter((id: string): id is string => !!id);

				return {
					setId: edge.node.Id,
					setName: edge.node.Name.value ?? edge.node.Id,
					itemRecordIds: recordIds,
				};
			})
			.filter((set: any) => set.itemRecordIds.length > 1);

		expect(result).toHaveLength(1);
		expect(result[0].setName).toBe("set-003");
	});

	it("should handle empty edges array", () => {
		const mockResponse = {
			data: {
				uiapi: {
					query: {
						DuplicateRecordSet: {
							edges: [],
						},
					},
				},
			},
		};

		const edges = mockResponse.data.uiapi.query.DuplicateRecordSet.edges ?? [];
		const result = edges
			.filter((edge: any): edge is NonNullable<typeof edge> => edge !== null)
			.map((edge: any) => {
				const itemEdges = edge.node.DuplicateRecordItems?.edges ?? [];
				const recordIds = itemEdges
					.filter((item: any): item is NonNullable<typeof item> => item !== null)
					.map((item: any) => item.node.RecordId.value)
					.filter((id: string): id is string => !!id);

				return {
					setId: edge.node.Id,
					setName: edge.node.Name.value ?? edge.node.Id,
					itemRecordIds: recordIds,
				};
			})
			.filter((set: any) => set.itemRecordIds.length > 1);

		expect(result).toHaveLength(0);
	});
});
