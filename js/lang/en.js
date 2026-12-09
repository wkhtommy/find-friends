const enOrd = n => { n = +n; return n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'); };
I18N['en-US'] = {
  'html.lang': 'en-US',
  'app.title': 'Find a Friend', 'doc.title': 'Find a Friend · 5 players, 3 decks',
  sep: ', ',
  'suit.S': 'Spades', 'suit.H': 'Hearts', 'suit.C': 'Clubs', 'suit.D': 'Diamonds', 'suit.T': 'trumps', 'suit.J': 'Joker',
  'jk.15': 'Small Joker', 'jk.16': 'Big Joker', 'jkface.15': 'J<br>O<br>K<br>E<br>R', 'jkface.16': 'J<br>O<br>K<br>E<br>R', 'jkface.long': true,
  'lv.over': 'past A', 'trump.nt': 'No trump', 'card.must': 'MUST',
  'bid.nt': 'No trump ({j} ×{n})',
  'c.mix': 'Mixed tractor ({p})', 'c.tri3': 'Triple tractor ({n} triples)', 'c.trac': 'Tractor ({n} pairs)',
  'c.triple': 'Triple', 'c.pair': 'Pair', 'c.single': 'Single', 'c.throw': 'Throw ({x})', 'c.plus': ' + ',
  'e.count': 'You must play {n} cards (you selected {m})', 'e.all': 'You still have {n} {s}; you must play them all',
  'e.suit': 'You have {s}; you must follow suit', 'e.mix': 'You have a matching mixed tractor; you must play it',
  'e.tractor': 'You have a tractor; you must follow with it', 'e.triple': 'You have a triple; you must play it', 'e.pair': 'You have a pair; you must play it',
  'e.pick': 'Select some cards', 'e.lead': 'A lead must be all one suit (all trumps count as one suit)', 'e.seven': 'Select exactly 7 cards',
  'log.newMatch': '<b>New game!</b> Whoever declares trump in the first hand becomes the dealer.',
  'log.hand': '<hr><b>—— Hand {n} ——</b> {who}, playing <b>{lv}</b>',
  'log.firstDealer': 'first hand: the declarer deals', 'log.dealerIs': 'dealer: {p}',
  'log.bid': '{p} declares <b>{b}</b>', 'log.over': '{p} overrides with <b>{b}</b>',
  'log.noBid': 'Nobody declared trump. Reshuffling.',
  'log.trump': 'Trump is <b>{tr}</b>. Dealer <b>{p}</b> takes the kitty.',
  'log.discard': '{p} buried 7 cards.',
  'log.call': a => `Dealer ${a.p} calls for a friend: <b class="hl">the ${enOrd(a.n)} ${a.c}</b>`,
  'log.throwFail': '{p} tried to throw {cs}. <b class="bad">Throw failed!</b> The smallest group must be played instead',
  'toast.throwFail': 'Throw failed! Someone can beat it, so your smallest group is played instead',
  'log.throwOk': '{p} <b>throw succeeded</b>',
  'log.play': '{p}: {cs}',
  'log.selfFriend': a => `<b class="hl">★ Dealer ${a.p} played the ${enOrd(a.n)} ${a.c} themselves. It is now 1 vs 4!</b>`,
  'log.friend': a => `<b class="hl">★ ${a.p} played the ${enOrd(a.n)} ${a.c} and is the dealer's friend!</b>`,
  'log.win': '→ <b>{p}</b> wins the trick', 'log.winPts': '→ <b>{p}</b> wins the trick and <b>{n}</b> points',
  'log.handEnd': '<b>Hand over</b>: opponents scored {n}. {r}',
  'res.dealer': 'The dealer\'s side held! Each of them goes up <b>{n}</b> level(s).',
  'res.dealerSolo': 'The dealer held alone! (1 vs 4, levels doubled) The dealer goes up <b>{n}</b> level(s).',
  'res.up0': 'The opponents take over! (no level change)', 'res.def': 'The opponents take over and each goes up <b>{n}</b> level(s)!',
  'log.joined': '📶 {p} joined in seat {n}', 'toast.joined': '{p} joined the room',
  'log.dropped': '📴 {p} disconnected. The computer is playing for them (rejoin with the same name to take over).', 'toast.dropped': '{p} disconnected; the computer is playing for them',
  'log.seats': 'Random seating: {list}',
  'end.title': 'Hand {n} finished', 'end.team': 'Dealer\'s side: {names}', 'end.solo': ' (1 vs 4)',
  'end.cond': a => `Friend card: the ${enOrd(a.n)} ${a.c}`, 'end.nofriend': ' (never played)',
  'end.pts': 'Opponents\' points in hand: <b>{d}</b>　Kitty points: {k}', 'end.dig': ' (opponents won the last trick ×{m} = <b>{b}</b>)',
  'end.nodig': ' (dealer\'s side won the last trick, not counted)', 'end.total': 'Opponents\' total: <b>{n}</b> / 300　→　{r}',
  'end.player': 'Player', 'end.role': 'Role', 'end.points': 'Points', 'end.level': 'Level', 'end.kitty': 'Kitty:',
  'end.champ': '🏆 {names} went past A and won the match!', 'end.again': 'Play again',
  'end.next': 'Next dealer: <b>{p}</b> (playing {lv})', 'end.nextBtn': 'Next hand', 'end.starting': 'Starting…',
  'end.waitHost': 'Waiting for the host to start a new match…',
  'role.dealer': 'Dealer', 'role.friend': 'Friend', 'role.def': 'Opp.',
  'hint.auto': 'Hints: auto-select', 'hint.must': 'Hints: must-play only', 'hint.off': 'Hints: off',
  'btn.last': 'Last trick', 'btn.played': "Play history", 'btn.kitty': 'Kitty', 'btn.rules': 'Rules', 'btn.new': 'New game',
  'info.hand': 'Hand {n}', 'info.dealer': 'Dealer: {x}', 'info.undecided': 'not decided', 'info.level': 'Level: <b>{lv}</b>',
  'info.trump': 'Trump: <b>{x}</b>', 'info.friend': a => `Friend: the ${enOrd(a.n)} ${a.c}`, 'info.dealerSelf': 'the dealer (1 vs 4)',
  'info.seen': ' ({n} played)', 'info.defPts': 'Opponents: <b>{n}</b>', 'info.nonDealerPts': 'Non-dealers: <b>{n}</b> (friend unknown)',
  'trump.pending': '{b} ({p})',
  'notes.title': 'Void:', 'notes.tip': 'Click to mark / unmark', 'notes.trump': 'T', 'seat.you': ' (you)',
  'seat.stats': 'Level <b>{lv}</b>　Cards <b>{n}</b>　Points <b class="pts">{p}</b>',
  'ctr.trick': '{d}<br>Points in trick: <b>{n}</b>', 'ctr.bid': '{p} declared<br><b>{b}</b>', 'ctr.bidding': 'Declaring trump…',
  'ctr.kitty': '{p} is burying…', 'ctr.friend': '{p} is calling a friend…',
  'deal.progress': 'Dealing ({i}/155)… declare as soon as you get a <b>{lv}</b>',
  'deal.final': 'Dealing done! <b>{s}</b> s left to declare or override', 'deal.now': '　Current: {p} declared <b>{b}</b>',
  'btn.bid': 'Declare {b}', 'btn.over': 'Override {b}', 'btn.fast': 'Deal faster',
  'wait.bidding': 'Waiting for {p} to declare…', 'wait.kitty': 'Waiting for {p} to bury…', 'wait.friend': 'Waiting for {p} to call a friend…', 'wait.play': 'Waiting for {p} to play…',
  'bidT.prompt': 'Declare trump: show <b>{lv}</b>s (more of one suit is stronger), or a pair or more of identical jokers for no trump.',
  'bidT.cur': ' Current: {p} with <b>{b}</b>.', 'bidT.top': ' (yours is highest)', 'btn.pass': 'Pass',
  'kitty.prompt': 'You are the dealer! Cards with a dashed frame came from the kitty. Select <b>7</b> to bury (<b>{n}</b>/7)',
  'btn.hint': 'Hint', 'btn.clear': 'Clear', 'btn.discard': 'Bury',
  'friend.prompt': 'Call a friend', 'btn.callFriend': 'Call friend',
  'play.lead': 'Your lead (single, pair, triple, tractor, mixed tractor, or several groups of one suit as a "throw")',
  'play.follow': 'Your turn to follow: the lead is <b>{n}</b> {s} ({d})', 'play.sel': '　Selected: <b>{n}</b>', 'btn.play': 'Play',
  'sugg': '💡 A suggestion is selected (press "{b}" or change it)', 'mustTip': 'Cards marked MUST in red have to be played',
  'ho.title': '{p}\'s turn', 'ho.body': 'Please pass the device to <b>{p}</b>. Everyone else, look away 🙈', 'ho.go': 'I\'m {p}, start',
  'fd.title': 'Call a friend',
  'fd.body': 'Whoever plays the <b>Nth copy</b> of the chosen card becomes your friend (your own copies count too; if you play the Nth copy yourself, it becomes 1 vs 4).',
  'fd.tip': '💡 Common play (not a rule): void one suit when burying, then call that suit\'s A. Your friend plays the A and you can trump that suit later.',
  'fd.nth': 'Copy no. {sel}', 'fd.have': 'You hold {n} × {c}', 'fd.kitty': '; {n} in the kitty',
  'fd.all3': '. ⚠ You have all three, so calling it means 1 vs 4!', 'fd.risk': '. ⚠ You hold {n}, so you could easily play copy no. {m} yourself and end up 1 vs 4',
  'btn.ok': 'OK', 'btn.close': 'Close',
  'lt.title': 'Last trick', 'lt.win': '{p} won {n} points', 'kt.title': 'Kitty', 'kt.pts': 'Kitty points: {n}',
  'pl.title': "Play history", 'pl.grid': 'Copies played of each card (3 of each; grey = all played)', 'pl.tricks': 'Trick by trick',
  'pl.trickN': 'Trick {n}', 'pl.none': 'No cards have been played yet this hand.', 'pl.current': 'in progress', 'pl.pts': '{n} pts',
  'pl.view': "Show:", 'pl.curOpt': "This hand (hand {n})", 'pl.handOpt': "Hand {n}",
  'setup.sub': '5 players · 3 decks · 7-card kitty', 'tab.local': 'This device', 'tab.host': 'Host online', 'tab.join': 'Join a room',
  'setup.humans': 'Human players:', 'setup.watch': '0 (watch the computers)', 'setup.nHum': '{n}', 'setup.speed': 'Computer speed:',
  'spd.fast': 'Fast', 'spd.mid': 'Medium', 'spd.slow': 'Slow', 'setup.seat': 'Seat {n}:', 'setup.lang': 'Language:', 'setup.hist': "Allow viewing the full play history (if off, only the last trick can be viewed)",
  'setup.hotseat': 'More than one human: take turns on the same device. A prompt appears when it is someone\'s turn, so no peeking.',
  'btn.start': 'Start game', 'setup.name': 'Your name:', 'btn.open': 'Open room', 'setup.code': 'Room code:', 'btn.join': 'Join',
  'setup.hostTip': 'You will get a <b>room code</b>. Friends open the same web address on their own devices, choose "Join a room" and enter the code (up to 5 people; empty seats are played by the computer). Your device is the host, so keep this page open while playing.',
  'setup.joinTip': 'Ask the host for the 4-character room code. If you get disconnected, rejoin with the same name to get your seat back.',
  'toast.code4': 'Enter the 4-character room code', 'player.n': 'Player {n}', 'player.x': 'Player',
  'ai.0': 'CPU Alpha', 'ai.1': 'CPU Bravo', 'ai.2': 'CPU Charlie', 'ai.3': 'CPU Delta', 'ai.4': 'CPU Echo',
  'cf.host': 'Close the room? (Everyone else will be disconnected)', 'cf.client': 'Leave the room?', 'cf.new': 'Start a new game?',
  'net.problem': 'Connection problem', 'btn.retry': 'Try again', 'btn.back': 'Back to menu',
  'net.peerFail': 'Could not load the online component (PeerJS). Check your internet connection and reload the page.',
  'net.opening': 'Opening room…', 'net.signal': 'Connecting to the matchmaking server', 'net.openFail': 'Could not open a room ({e}). Check your connection and try again.',
  'net.full': 'The room is full (all 5 seats are taken)', 'net.fullGame': 'The game has started and all 5 seats have human players',
  'net.host': ' (host)', 'net.you': '← you', 'net.empty': '🤖 {ai} (empty seat, waiting…)',
  'net.room': 'Online room', 'net.code': 'Room code:', 'net.invite': 'Send friends this link:', 'btn.copy': 'Copy',
  'net.fileWarn': '⚠ This page was opened as a file (file://), so friends cannot join. It needs to be on the web (e.g. GitHub Pages).',
  'net.lobbyTip': 'Friends open the same address → "Join a room" → enter the code. Empty seats are played by the computer; people can also join after the game starts to replace a computer. Seats are <b>assigned randomly</b> at the start.',
  'net.close': 'Close room', 'net.start': 'Start game ({n} human)', 'toast.copied': 'Link copied',
  'net.retrying': 'Reconnecting (attempt {n})…',
  'net.joining': 'Joining room {c}…', 'net.connHost': 'Connecting to the host', 'btn.cancel': 'Cancel',
  'net.timeout': 'Could not reach room {c} (timed out). Check the code, and make sure the host still has the page open.',
  'net.noRoom': 'Room {c} not found. Check the code, and make sure the host still has the page open.',
  'net.err': 'Connection error ({e}).', 'net.closed': 'The host closed the room.',
  'net.lostT': 'Disconnected from the host', 'net.lostB': 'The connection may be unstable, or the host closed the page. Reconnect to get your seat back (the computer plays for you meanwhile).',
  'btn.reconnect': 'Reconnect', 'net.roomT': 'Room {c}', 'net.waitStart': 'Waiting for the host to start… (seats are assigned randomly)', 'btn.leave': 'Leave',
  'rules.title': 'Find a Friend · Rules',
  'rules.body': `<ul class="rules">
    <li><b>Players and cards</b>: 5 players, 3 decks including jokers (162 cards). Each player gets 31 cards; 7 go to the kitty.</li>
    <li><b>Point cards</b>: 5 = 5 points, 10 and K = 10 points. 300 points in total.</li>
    <li><b>Levels</b>: everyone has their own level, starting at 2. Each hand is played at the <b>dealer's level</b>.</li>
    <li><b>Declaring trump</b>: you can declare while the cards are being dealt (with several humans on one device, players take turns after the deal). Show cards of the current level (e.g. 2s when playing 2); more of one suit is stronger (1 &lt; 2 &lt; 3). Two or more identical jokers declare <b>no trump</b> (small-joker pair &gt; level pair, big-joker pair &gt; small-joker pair, three &gt; two). In the first hand the strongest declarer becomes dealer. There are a few seconds after the deal to override.</li>
    <li><b>Trump order</b>: big joker &gt; small joker &gt; level card of the trump suit &gt; level cards of other suits &gt; trump suit A, K … 2. With no trump, only jokers and level cards are trumps.</li>
    <li><b>Kitty</b>: the dealer picks up the 7 kitty cards and buries 7 cards.</li>
    <li><b>Calling a friend</b>: the dealer names "the Nth copy of a card". Whoever plays that copy becomes the dealer's friend (2 vs 3). If the dealer plays it, it is 1 vs 4. Until the friend appears, nobody knows the teams.</li>
    <li><b>Leading</b>: the dealer leads first. Combinations: single, pair, triple (three identical cards), tractor (consecutive pairs), triple tractor (consecutive triples), <b>mixed tractor</b> (consecutive pairs and triples, e.g. 99+101010, 999+1010, 99+101010+JJ). You can <b>throw</b> several top groups of one suit together, but if someone can beat any group, you must play your smallest group instead.</li>
    <li><b>Following</b>: follow suit. If you have a pair you must play a pair, likewise triples and tractors, and you must play a matching mixed tractor if you have one. If you are void, discard anything or trump (only the same combination can win).</li>
    <li><b>Beating a mixed tractor</b>: the leader sets the combination. To win you need a mixed tractor with the same number of pairs and triples and a higher top rank; the order does not matter (3+2 beats 2+3). Plain tractors and triple tractors cannot beat a mixed tractor.</li>
    <li><b>Kitty bonus</b>: if the opponents win the last trick, the kitty points × 2 × (size of the largest group in the last lead) go to the opponents.</li>
    <li><b>Leveling up</b> (opponents' total): 0 → dealer's side +3 levels; 5–55 → +2; 60–115 → +1; 120–175 → opponents take over; from 180, opponents gain 1 level per extra 60 points. Holding 1 vs 4 doubles the level gain.</li>
    <li><b>Next dealer</b>: if the dealer's side holds, the <b>friend</b> deals next (after 1 vs 4 the dealer continues). If the opponents take over, the next opponent after the dealer deals.</li>
    <li><b>Winning</b>: the first player to go past A wins the match.</li>
    <li><b>Strategy (not a rule)</b>: dealers often void a suit when burying and call that suit's A, so players tend to assume the dealer is void in the friend suit. Don't bury too many points, though. The computer plays like this too, but not every time.</li>
    <li><b>Notes</b>: during play, each seat has small "Void" boxes. Click to mark which suits you think that player is out of. They are only for you.</li>
    <li><b>Play history</b>: "Last trick" shows the previous trick; "Play history" shows every card played in this hand and in earlier hands, trick by trick.</li>
    <li><b>Online play</b>: one person chooses "Host online" to get a room code; the others choose "Join a room" on their own devices. The host must keep the page open. If someone disconnects, the computer plays for them until they rejoin with the same name.</li>
  </ul>`
};
// 英式英文：只改唔同嘅字
I18N['en-GB'] = {
  'html.lang': 'en-GB',
  'doc.title': 'Find a Friend · 5 players, 3 packs',
  'setup.sub': '5 players · 3 packs · 7-card kitty',
  'lv.over': 'beyond A',
  'pl.grid': 'Copies played of each card (3 of each; grey = all played)',
  'end.champ': '🏆 {names} went beyond A and won the match!',
  'net.fileWarn': '⚠ This page has been opened as a file (file://), so friends cannot join. It needs to be on the web (e.g. GitHub Pages).',
  'net.lostB': 'The connection may be unstable, or the host has closed the page. Reconnect to get your seat back (the computer plays for you in the meantime).',
  'setup.hotseat': 'More than one human: take turns on the same device. A prompt appears when it is someone\'s go, so no peeking.',
  'kitty.prompt': 'You are the dealer! Cards with a dashed border came from the kitty. Select <b>7</b> to bury (<b>{n}</b>/7)',
  'fd.risk': '. ⚠ You hold {n}, so you could easily play copy no. {m} yourself and end up 1 vs 4',
  'rules.body': I18N['en-US']['rules.body']
    .replace('3 decks including jokers', '3 packs including jokers')
    .replace('the first player to go past A', 'the first player to go beyond A')
    .replace('Leveling up', 'Levelling up')
    .replace('Don\'t bury too many points, though.', 'Mind you, don\'t bury too many points.')
};
