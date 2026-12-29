# What is said in each film, line by line; and again, spelt out for the voice, where it has to be. A | is where a breath is taken: what is on
# either side of it has a time of its own in <film>_said.py. Every claim here is something that kind of account can do in the app today.
FILMS = {
    'home': dict(
        title='Your home, made clear', who='For homeowners', voice={'bf_isabella': 0.45, 'bf_emma': 0.55}, speed=0.9,
        lines=[
            ('c1', 'This is your home.'),
            ('c2', 'And this...| is everything behind the walls.'),
            ('c3', 'Every cable.| Every socket.| Every switch.'),
            ('c3b', 'Drawn by your electrician,| and shared with you.'),
            ('c4', 'Open it on your phone,| and walk from room to room.'),
            ('c5', 'Press a fuse,| and see exactly what it looks after.'),
            ('c6', "Something not working?| Say what's wrong,| add a photo,| and pick the days that suit you."),
            ('c7', "And if it can't wait,| say so."),
            ('c8', "Want a socket here,| and a light there?| Don't describe it.| Show it."),
            ('c9', 'Your quote comes back| with everything in its place.'),
            ('c9b', 'Happy?| Say yes,| with one tap.'),
            ('c10', 'And when the work is done,| your certificates are all here.| Safe,| and easy to find.'),
            ('c11', "Your home's electrics...| made clear."),
            ('c12', 'EProject.| Ask your electrician.', 'E Project.| Ask your electrician.'),
        ]),
    'trade': dict(
        title='Draw it once', who='For electricians', voice={'bm_fable': 1.0}, speed=1.02, calm=4.35, pace={'e1': 1.2},      # the first line keeps up with six switches
        lines=[
            ('e1', 'The drawing.| The calcs.| The test sheet.| The certificate.| The quote.| The invoice.', 'The drawing...| the calks...| the test sheet...| the certificate...| the quote...| the invoice.'),
            ('e2', 'What if you only had to do it once?'),
            ('e3', "Draw the job in minutes,| or trace over the plan you've been given."),
            ('e4', 'Drop in a socket,| and the cable finds its own way back.'),
            ('e4b', 'Routed.| Measured.| Counted.'),
            ('e5', "Walk the job,| before you've lifted a board."),
            ('e6', 'Volt drop,| Zs| and cable size,| worked out to BS 7671| as you go.', 'Volt drop,| zed ess,| and cable size,| worked out to B S seventy-six seventy-one,| as you go.'),
            ('e7', 'No drawing?| Photograph the board.| It reads the circuits in,| ready for you to check.'),
            ('e8', "Mark up the work,| shot by shot,| and send it to whoever's doing it."),
            ('e9', 'Price it straight from the drawing.'),
            ('e10', 'Test it,| and your readings land on the certificate.'),
            ('e11', "And the invoice?| That's already written."),
            ('e12', 'EProject.| Draw it once.| The rest follows.', 'E Project.| Draw it once.| The rest follows.'),
        ]),
    'site': dict(
        title='Walk it before you build it', who='For site developers', voice={'bf_isabella': 1.0}, speed=0.88, shape={'d4': {'socket,': dict(ɒ=5, k=4, ɪ=3, t=3)}},      # left to itself: "sock-eet"
        lines=[
            ('d1', 'Before the first brick is laid...'),
            ('d2', 'walk through the finished site.'),
            ('d3', 'Every plot.| Every road.| Every lamp post.'),
            ('d4', 'Step inside,| and see where every socket,| switch| and light is going.'),
            ('d5', 'Move one now,| and it costs you nothing.'),
            ('d5b', "Move it after the plasterer's been...| and you know what that costs."),
            ('d6', 'First fix.| Second fix.| Tested.| Signed off.'),
            ('d6b', 'See how far every plot has got,| without leaving your desk.'),
            ('d7', "Spotted something?| Point at it,| say what needs doing,| and it's with your electrician."),
            ('d8', 'And at handover,| every certificate,| every circuit| and every asset is there.| Plot by plot.'),
            ('d9', 'Build it once,| on screen.| Then build it right.'),
            ('d10', 'EProject.| Walk it| before you build it.', 'E Project.| Walk it,| before you build it.'),
        ]),
    'work': dict(
        title='Know your building', who='For businesses', voice={'bf_isabella': 0.45, 'bf_emma': 0.55}, speed=0.96,
        lines=[
            ('b1', 'Which breaker feeds this?'), ('b2', 'When was it last tested?'), ('b3', "Where's the certificate?"),
            ('b4', "You shouldn't have to ask."),
            ('b5', 'This is your building.| Every board,| every circuit,| every light,| in one place.'),
            ('b6', "Type what you're looking for...| and you're standing in front of it."),
            ('b7', "Every asset carries its own record.| What it is.| When it went in.| When it's next due."),
            ('b8', 'So nothing creeps up on you.'),
            ('b9', "Something's failed?| Point to it,| say what's wrong,| and choose a day that keeps you open."),
            ('b10', 'Planning a change?| See it in place,| see the price,| and say yes.'),
            ('b11', 'One shop,| or fifty sites.| Ready for the inspector,| the insurer,| and Monday morning.'),
            ('b12', 'EProject.| Know your building.', 'E Project.| Know your building.'),
        ]),
}
