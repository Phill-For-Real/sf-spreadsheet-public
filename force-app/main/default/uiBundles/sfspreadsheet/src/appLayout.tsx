import { Outlet, Link } from "react-router";

export default function AppLayout() {
	return (
		<>
			<nav className="bg-white border-b border-gray-200">
				<div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
					<div className="flex justify-between items-center h-16">
						<Link to="/" className="text-xl font-semibold text-gray-900">
							Salesforce Sheets
						</Link>
					</div>
				</div>
			</nav>
			<Outlet />
		</>
	);
}
