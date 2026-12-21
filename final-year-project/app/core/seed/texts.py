"""Sample course notes and faculty information for the demo.

The notes are short teaching summaries written for the demo. The faculty
information (fees, dates, contacts) is invented sample data and must be
replaced with office-approved text before any pilot.
"""

COURSE_NOTES = {
    "SEN 403": [
        (
            "Week 3 notes: Levels of testing",
            """Software testing is the process of running a program with the aim of finding defects before users do. Testing cannot show that a program has no defects; it can only show that defects are present.

Unit testing is testing the smallest testable parts of a program, such as a single function or class, on their own. Unit tests are written by developers, run quickly and are usually automated with a framework such as pytest or JUnit. A good unit test checks one behaviour and gives the same result every time it runs.

Integration testing is testing how separate units work together, for example a view that calls a database layer. Many defects appear at the boundaries between units, such as wrong data formats or wrong assumptions about who validates an input.

System testing is testing the complete, integrated system against its requirements. It is usually done by a separate test team in an environment close to the real one.

Acceptance testing is testing carried out by or for the users to decide whether the system is good enough to accept. User acceptance testing at MIU would involve real lecturers and students trying the system on their own tasks.""",
        ),
        (
            "Week 5 notes: Black-box test design",
            """Black-box testing is designing tests from the specification alone, without looking at the code. The tester asks what the system should do for a given input.

Equivalence partitioning is dividing the possible inputs into groups that the program should treat the same way, then testing one value from each group. For an attendance percentage, the groups might be below 0, 0 to 74, 75 to 100 and above 100.

Boundary value analysis is testing at and on either side of the edges between partitions, because many defects sit at the edges. For the 75% attendance rule, good test values are 74, 75 and 76.

Decision table testing is listing every combination of conditions and the action the system should take for each. It suits business rules with several conditions, such as whether a student is flagged amber or red on an early warning dashboard.

A test case records the input, the steps, the expected result and the actual result. A test case passes when the actual result matches the expected result.""",
        ),
        (
            "Week 7 notes: White-box testing and coverage",
            """White-box testing is designing tests from the internal structure of the code. The tester reads the code and chooses inputs that exercise its paths.

Statement coverage is the percentage of statements in the code that the tests execute at least once. Branch coverage is the percentage of decision outcomes, true and false, that the tests execute. Branch coverage is stronger than statement coverage, because a test suite can execute every statement without taking every branch.

Regression testing is re-running existing tests after a change to check that the change has not broken something that used to work. Automated unit tests make regression testing cheap, which is why teams run them on every commit.

Quality assurance is wider than testing. It covers the process: reviews, coding standards, version control and how defects are reported and tracked.""",
        ),
    ],
    "SEN 401": [
        (
            "Week 2 notes: Project planning",
            """A software project is a temporary piece of work with a defined start, end and goal, such as delivering a working student portal by the end of a semester.

The work breakdown structure is a hierarchy that divides the project into smaller pieces of work until each piece can be estimated and assigned. The lowest level is called a work package.

A milestone is a significant point in the project that marks the end of a stage, such as approval of the requirements document. Milestones take no time; they are checkpoints.

A Gantt chart is a bar chart that shows tasks against time, with their start dates, durations and dependencies. It helps a team see what should be happening this week.

The critical path is the longest chain of dependent tasks through the project. Any delay on the critical path delays the whole project, so project managers watch those tasks most closely.""",
        ),
        (
            "Week 4 notes: Agile and Scrum",
            """Agile development is an approach that delivers working software in short cycles and adjusts the plan based on feedback. It values working software and customer collaboration over long documents and fixed plans.

Scrum is an agile framework in which a small team works in fixed-length iterations called sprints, usually one to four weeks long.

The product backlog is the ordered list of everything the product might need, kept by the product owner. The sprint backlog is the set of backlog items the team commits to in one sprint, with the plan for delivering them.

The daily scrum is a short meeting, about fifteen minutes, where the team checks progress towards the sprint goal. The sprint review shows the finished work to stakeholders, and the sprint retrospective looks at how the team can work better.

Velocity is the amount of work a team finishes in a sprint, often measured in story points. Teams use it to forecast how many sprints the remaining backlog will take.""",
        ),
        (
            "Week 6 notes: Risk management",
            """A risk is an uncertain event that would affect the project if it happened, such as a key developer leaving or a server not being ready on time.

Risk management is identifying risks, judging their likelihood and impact, and planning a response before they happen. A risk register records each risk, its owner, its score and its response.

Common responses are to avoid the risk by changing the plan, reduce it by acting early, transfer it to someone better placed to handle it, or accept it and keep a contingency.

Power supply and internet access are real risks for projects in many Nigerian institutions, so a plan should include offline work, backups and generator or solar time for servers.""",
        ),
    ],
    "CSC 401": [
        (
            "Week 3 notes: Search",
            """Artificial intelligence is the study of building systems that act sensibly in their environment, for example by finding a route, playing a game or understanding language.

A search problem is defined by an initial state, the actions available, a goal test and a path cost. Many puzzles and route-finding tasks can be written as search problems.

Breadth-first search is a search that expands the shallowest unexpanded node first. It finds the shortest path when every step costs the same, but it needs a lot of memory.

Depth-first search is a search that expands the deepest unexpanded node first. It uses little memory but may go down a long wrong path and does not always find the shortest solution.

A heuristic is an estimate of how far a state is from the goal. A* search is a search that expands the node with the lowest total of path cost so far plus the heuristic estimate. With an admissible heuristic, one that never overestimates, A* finds an optimal path.""",
        ),
        (
            "Week 6 notes: Machine learning basics",
            """Machine learning is building programs that improve at a task from data instead of being programmed with every rule.

Supervised learning is learning from examples that come with the correct answer, called labels. Predicting whether a student will pass a course from past attendance and CA scores is a supervised learning task.

Unsupervised learning is finding structure in data that has no labels, for example grouping students with similar study habits. Clustering is the usual unsupervised task.

Overfitting is when a model learns the training data too closely, including its noise, and then performs badly on new data. Keeping a separate test set shows whether a model has overfitted.

A confusion matrix is a table that compares a classifier's predictions with the true labels. From it we can calculate accuracy, precision and recall.""",
        ),
    ],
    "SEN 405": [
        (
            "Week 4 notes: Usability",
            """Usability is how easily and pleasantly people can use a system to reach their goals. ISO 9241-11 describes it in terms of effectiveness, efficiency and satisfaction.

The System Usability Scale is a ten-question questionnaire that gives a usability score from 0 to 100. A score above 68 is usually treated as above average.

Heuristic evaluation is an inspection method in which a few evaluators check an interface against a list of usability principles, such as visibility of system status and error prevention.

A persona is a short description of a typical user, with their goals and context, used to keep the design focused on real people. For MIU Connect, one persona could be a 300 level student who reads announcements on a low-cost Android phone with limited data.""",
        ),
    ],
    "SEN 407": [
        (
            "Week 2 notes: Architecture styles",
            """Software architecture is the high-level structure of a system: its main components, how they communicate and the reasons for those choices.

A layered architecture is a style that groups the system into layers, such as presentation, business logic and data, where each layer only uses the one below it.

Model-View-Controller is a pattern that separates the data and rules (model), what the user sees (view) and the code that handles input (controller). Django follows a close variant called Model-View-Template.

A design pattern is a reusable solution to a common design problem. The Observer pattern lets objects subscribe to events from another object, which is how a notification service can tell many students about one announcement.""",
        ),
    ],
    "CYB 401": [
        (
            "Week 3 notes: Security principles",
            """Information security is protecting information from unauthorised access, change and loss. The CIA triad names its three goals: confidentiality, integrity and availability.

Confidentiality is making sure that only authorised people can read information, for example that students see only their own fee records.

Integrity is making sure that information is not changed without authorisation, for example that nobody can edit a CA score except the course lecturer.

Availability is making sure that information and services are there when authorised users need them.

The principle of least privilege is giving each user only the access they need for their role and nothing more. Role-based access control applies it by attaching permissions to roles instead of to individual users.""",
        ),
    ],
}

KNOWLEDGE_BASE = [
    (
        "Bursary",
        "School fees and how to pay (sample)",
        """Fees for the 2026/2027 session are set per level and programme. For 400 level Software Engineering, tuition is 650,000 naira, with a departmental fee of 25,000 naira, an ICT and e-library fee of 30,000 naira and a medical fee of 15,000 naira.

Fees are paid by bank transfer or at the bank into the University account shown on the student's invoice. Students may pay in two instalments: at least 60 percent before registration closes and the balance before the first semester examinations.

After paying, students should upload or present the bank receipt to the Bursary. The Bursary records the payment and it then appears on the student's fee statement in MIU Connect. MIU Connect shows fee records only; it does not take payments.""",
    ),
    (
        "Admissions",
        "Entry requirements for Faculty of Computing programmes (sample)",
        """The Faculty of Computing offers B.Sc. Computer Science, B.Sc. Software Engineering, B.Sc. Cyber Security and B.Sc. Information Technology.

Applicants need five credit passes at O'Level (WAEC, NECO or NABTEB) in not more than two sittings, including English Language, Mathematics and Physics, plus two other science or relevant subjects. For Information Technology, Physics may be replaced by Economics.

Applicants must also choose Mewar International University in UTME and meet the University's cut-off mark, then complete the University's screening. Direct entry applicants with a relevant National Diploma at upper credit or above may be admitted into 200 level.""",
    ),
    (
        "Faculty Office",
        "Academic calendar, first semester 2026/2027 (sample)",
        """First semester lectures for the 2026/2027 session began on Monday 5 October 2026. Course registration closes on Friday 23 October 2026.

The mid-semester break runs from Monday 30 November to Friday 4 December 2026. Lectures end on Friday 15 January 2027.

First semester examinations run from Monday 25 January to Friday 5 February 2027. Second semester lectures begin on Monday 1 March 2027.""",
    ),
    (
        "Faculty Office",
        "Office hours and contacts (sample)",
        """Office hours are Monday to Friday, 8:30 am to 4:30 pm. Faculty offices are closed on public holidays.

The Faculty Office handles course registration, timetables and letters. The Bursary handles fees and receipts. The Registry handles results, transcripts and change of programme. Student Affairs handles hostels, welfare and student conduct. The Admissions Office handles enquiries from prospective students and campus visits.

Parents who want information about a particular student should contact the relevant office during office hours. For privacy, staff will confirm who they are speaking to before sharing any student information.""",
    ),
    (
        "Registry",
        "Transcripts and result enquiries (sample)",
        """Graduates can request an official transcript from the Registry. The transcript fee is 20,000 naira within Nigeria and 40,000 naira for transcripts sent abroad. Transcripts are processed within ten working days of payment.

Results are released to students through the University portal after approval by the Senate. Students who believe a result is missing or wrong should raise a complaint with the Registry, giving the course code and session.""",
    ),
    (
        "Admissions",
        "Campus visits and hostels (sample)",
        """Prospective students and parents are welcome to visit the campus on weekdays between 10 am and 2 pm. Visits can be booked through the admissions advisor on the MIU Connect public page, and admissions staff confirm by phone.

On-campus hostels are available for first year students and are allocated by Student Affairs after fees are paid. Hostel rooms are shared by two or four students. Accommodation fees are separate from tuition.""",
    ),
]
