# Several machines

Using agents on other machines from one Hydor. [Back to the README](../README.md).

Run Hydor on each machine where agents should work (a desktop, a GPU box, a cloud VM), then use them
all from one of them: Settings → Machines → Add a machine. Each machine keeps its own sessions, files,
terminals and sign-ins. The sidebar switches between them, and notices from every machine reach you on the
one you opened. The machine row at the top of the sidebar tells you what happened on the others: a number for
sessions that finished there since you last looked, and a dot for sessions waiting on you. Its menu lists each
machine's recent finished sessions (one click opens one on its machine), and says when a machine is updating
("Updating · 45%") or restarting into a new version ("Restarting…"). With the sidebar hidden, the rail's Sessions
tile carries a dot for the same.

1. On the other machine, make an access token: in its own Settings → Machines, or run
   `node dist/server/cli.js access-token "my laptop"` in its Hydor folder.
2. On the machine you use, add it with that token:
   - **Over SSH**, the simplest: give the SSH host (an entry of `~/.ssh/config`, or `user@host`) and the port
     Hydor listens on there (8790). The server opens the tunnel itself with its own SSH keys, which
     must work without a passphrase prompt, and the other machine keeps listening on `127.0.0.1` only.
   - **By its address**, on a private network or a VPN such as Tailscale: for example `http://100.64.0.5:8790`.
     Set `HOST` on that machine so it listens on that address.

A machine that cannot be reached from here, a laptop behind a router say, can still let this one open it: on that
machine, in its Settings → Machines, switch on **Let … open this machine** under this one's row (it asks first).
Then this one lists it like any other, reached **Through its own connection**: it opens it, sees its sessions and
uses its terminals, files and projects, with no VPN, SSH or port to open on that machine. The connection is made from
that machine to this one, so it works while Hydor runs there and it is awake. Turning the switch off there, or revoking
its token under that machine's **Access from other machines**, stops it at once; removing it here asks first and
stops that machine letting this one in. Both need Hydor 0.123.0 or newer. See
[Let a machine you use open this one](guide/20-devices.md#let-a-machine-you-use-open-this-one).

This one can ask for it too, so you can start from either machine: its Settings → Machines lists, under **Machines that use
this one**, the machines connected to it now, and **Ask to open it** puts the question on that machine (in Hydor, and as a
notification there), where **Let it open this machine** or **Not now** answers it. Adding a machine can set up both ways at
once: switch on **Let it open this machine too** in the Add a machine dialog. Asking needs Hydor 0.126.0 or newer on both. See
[Ask a machine to let this one open it](guide/20-devices.md#ask-a-machine-to-let-this-one-open-it).

A project can go from one machine to another too: its ⋯ menu → **Send to another machine…** copies it, moves it or keeps it
in sync with a copy there, with its files and Git history, skills, notes, wiki, documents and agents (its conversations stay
where they were). Both machines need Hydor 0.120.0 or newer. From a machine's own pages a project can also go to a machine that uses it, while it is connected: that machine does the sending itself (both need 0.122.0 or newer). Once a machine lets this one open it, it is one of the machines here, and projects go both ways, from its pages too, staying in sync whichever machine keeps the link. See [Send a project to another machine](guide/04-projects.md#send-a-project-to-another-machine).

To keep a project in sync across more machines, use **Add another machine** after the first copy arrives, or **Add a sync machine…** in the project's menu on the machine that keeps the links. The selected copies pass file and memory changes through that machine. Open the project's sync status to see or stop each link.

When both machines have a project's folder already, on a NAS or a network drive, **Use a shared folder** in the same dialog links the two projects without copying a file: Hydor makes sure that it is the same folder, and keeps the project's details, agents, settings, skills and notes in step. A copy kept in sync keeps its agents and settings in step now too. See [Use a shared folder](guide/04-projects.md#use-a-shared-folder).

A scheduled task can move to another machine (its ⋯ menu → **Move to another machine…**), and then runs only there. See [Move a task to another machine](guide/12-tasks.md#move-a-task-to-another-machine).

Skills of your own, plugins, connected accounts and MCP servers can be kept the same on two machines: Settings → Machines, the machine's ⋯ menu → **Skills, plugins and connections…**. Whether each is on, its sign-in and its keys stay on each machine. See [Keep skills, plugins and connections in step](guide/20-devices.md#keep-skills-plugins-and-connections-in-step).

An access token can do all you can do on its machine, so make one for each machine that connects, and revoke
it when that machine no longer needs it. Dev-server previews work on the machine you opened only.

Keep the machines on the same Hydor version. The app you open shows another machine's pages in its own version, so a
machine with an older Hydor can lack what some of its pages need. Opening one offers to update it from there (as its own
Settings → General Update now does, with agents there carrying on), or to open it anyway. The page shows how far a
copy from git has got (a percentage, a bar, the step and about how long is left); an older Hydor there can't say, so
the page estimates it from the step it is on. A copy from git or Docker
older than 0.78.0 can't update itself past Hydor's rewritten history ("Not possible to fast-forward, aborting."): the
page then gives the command to run on that machine once ([install.md](install.md) has the other ways).
