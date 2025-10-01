export const calculateSalary = (attendance, salaryPerDay, startDate, endDate) => {
	const start = new Date(startDate);
	const end = new Date(endDate);
	const daysInRange = [];
	
	// Generate array of dates in range
	for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
		daysInRange.push(d.toISOString().split('T')[0]);
	}
	
	// Count present days
	const presentDays = daysInRange.filter(date => {
		const attendanceRecord = attendance.find(a => a.date === date);
		return attendanceRecord && attendanceRecord.present;
	}).length;
	
	// Calculate salary
	const totalSalary = presentDays * salaryPerDay;
	
	return {
		totalDays: daysInRange.length,
		presentDays,
		absentDays: daysInRange.length - presentDays,
		salaryPerDay,
		totalSalary
	};
};
