-- S3V7N Digital Frames launcher. scripts/mac/make-app.mjs fills in the
-- placeholders and compiles this into a stay-open app with osacompile.
-- Opening the app starts the studio; Quit (Cmd+Q or the Dock) stops it.

property repoPath : "__REPO__"
property studioURL : "http://localhost:__PORT__"
global serverPid

on run
	set serverPid to ""
	try
		set serverPid to do shell script "SDF_PORT=__PORT__ " & quoted form of (repoPath & "/scripts/mac/launch.sh")
	on error errorMessage number errorNumber
		if errorNumber is 3 then
			display alert "Node.js is missing" message "S3V7N Digital Frames needs Node.js 22 or later. Install it from nodejs.org, then open the app again." as critical
		else if errorNumber is 2 then
			display alert "The project folder moved" message "Open Terminal in the new folder and run: npm run mac-app" as critical
		else
			display alert "S3V7N Digital Frames could not start" message errorMessage as critical
		end if
		quit
	end try
end run

-- Clicking the Dock icon opens the studio again.
on reopen
	do shell script "open " & quoted form of studioURL
end reopen

-- Close the app when the studio stops by itself, and say why if it failed.
on idle
	if serverPid is "" then return 5
	try
		do shell script "kill -0 " & serverPid
	on error
		set serverPid to ""
		set lastLines to do shell script "tail -n 4 \"$HOME/Library/Logs/S3V7N Digital Frames.log\" || true"
		if lastLines does not contain "already running" then
			display alert "The studio stopped" message lastLines & return & return & "Full log: ~/Library/Logs/S3V7N Digital Frames.log" as warning
		end if
		quit
	end try
	return 5
end idle

on quit
	if serverPid is not "" then
		do shell script "kill -TERM " & serverPid & " 2>/dev/null || true"
		set serverPid to ""
	end if
	continue quit
end quit
