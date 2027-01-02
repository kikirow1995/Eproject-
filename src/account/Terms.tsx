// What people agree to when they sign up, in plain words. A starting point: see ACCOUNTS.md, which
// says what still has to be filled in and checked before the app is opened to the public.

import { useState } from 'react'
import { Modal, Seg } from '../ui/kit'
import { CONTACT } from './config'
import { useSide } from './side'
import { onTeam, pounds, useAccount } from './state'

export function Terms({ onClose, show = 'terms' }: { onClose: () => void; show?: 'terms' | 'privacy' }) {
  const p = useAccount((s) => s.prices)
  // nobody else is told that there is such a thing
  const team = useAccount((s) => onTeam(s.me))
  const door = useSide((s) => s.door === 'certiphase')
  const [on, setOn] = useState<'terms' | 'privacy'>(show)
  return (
    <Modal wide title={<Seg value={on} onChange={setOn} options={[{ value: 'terms', label: 'Terms' }, { value: 'privacy', label: 'Privacy' }]} />} onClose={onClose}>
      <div className="col gap12 terms">
        {CONTACT && <p>This app is run by {CONTACT}.</p>}
        {on === 'terms' ? (
          <>
            <h3>What you get</h3>
            <p>
              Engineers can draw, wire, test and certify as many builds as they like, and share them with customers. Customers can look round the builds shared with them, and read the certificates for them.
            </p>
            <h3>What it costs</h3>
            <p>
              {p
                ? `Engineers pay ${pounds(p.engineer_first)} a month for the first engineer in a company and ${pounds(p.engineer_extra)} a month for each one after that. Customers pay ${pounds(p.customer)} a month. Each request to have other work added to a build is ${pounds(p.request)}.`
                : 'The prices are shown before you pay.'}{' '}
              Payment is taken every month until you stop it, which you can do at any time from the Account page: it then runs to the end of the month you have paid for. The fee for a request is for looking at it, whether or not it is accepted.
            </p>
            <h3>Whose work it is</h3>
            <p>
              Whoever signs a certificate is responsible for it, and for the design, inspection and testing behind it. The figures and checks in the app are there to help, and are to be confirmed against the current standard. Keep copies of the certificates you issue.
            </p>
            <h3>The AI</h3>
            <p>
              Where it is switched on for you, you can ask Claude, made by Anthropic, questions, and have it do things in the app for you, such as drawing and changing your builds. It can get things wrong: check what it says and what it does before you rely on it, and before you sign anything it has filled in. If you pay for it, what you use is added up at what it came to, our fee included, and £10 is taken from your card each time it reaches £10. You say how much can be used in a week, and can stop it at any time: what you have used by then is paid for first.
            </p>
            <h3>If your membership stops</h3>
            <p>Engineers can still open, print and download everything they have made. Customers cannot look at their builds again until it is restarted.</p>
            <h3>Closing accounts</h3>
            <p>The creator of the app can close an account that is misused. Payments stop when that happens.</p>
          </>
        ) : (
          <>
            <h3>What is kept</h3>
            <p>Your name, email address and phone number; for engineers, your company’s details, your builds, the photos on them and your certificates; for customers, what you have asked for and the certificates you have sent in. If you tell us something about the app, what you write, the pictures you add, the page you were on, and the kind of phone or computer you were using.</p>
            <h3>Who can see it</h3>
            <p>
              <b>The creator of the app can see every build engineers make, with everything in it</b>, including the names and addresses of the people the work is for. Engineers: tell your customers this. Otherwise a build is seen only by the engineers in the company that made it, the customers it is shared with, who see a copy, and any engineer in another company that it is sent to, who gets a build of their own. A job or a note on a build can also be sent to an engineer by itself: they see the drawing, what the build is called, and its address where whoever sends it says so. Prices are left out of all of these. What you say about the app is seen only by you and the creator. Whoever is sent a build sees the name, company and email address of whoever sent it.
            </p>
            {(team || door) && (
              <>
                <h3>If you work for Certiphase</h3>
                <p>
                  The Certiphase section holds your name, phone number, email address and photo, your emergency contact, your timesheets, leave and sickness records, your qualifications, your bonuses and expenses, and the notes and photos you add to jobs. The creator can see all of it. Colleagues can see your name, number and photo, which of their jobs you are assigned to, and what you add to those jobs. They cannot see your timesheets, pay, leave or the reason for it.
                </p>
              </>
            )}
            <h3>Who else handles it</h3>
            <p>It is stored for us by Supabase. Payments are taken by Stripe: your card number goes straight to them and never comes to us. We are told what kind of card it is, its last four numbers and when it runs out, so that you can see which one pays. If you have said that you will pay for the AI, £10 is taken from it each time that £10 has been used. You say how much can be used in a week, and can stop it at any time, on your Account page.</p>
            <p>
              If you use the AI, or have a board read from a photo, it is done by Anthropic, in the United States. What you write to it, the pictures you send it, and what it reads of the build or the work you are asking about go to them. A chat is seen only by you: not even the creator can read it. Deleting it deletes it there as well, and what they hold is deleted in any case once you have not used it for two months.
            </p>
            <h3>Your rights</h3>
            <p>You can ask to see what is held about you, to have it put right, or to have it deleted. Some certificates have to be kept for a time by law.</p>
          </>
        )}
      </div>
    </Modal>
  )
}
