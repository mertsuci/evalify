# Evalify
A glorious artifact evaluation software with research purposes in mind.
Project Title: Evalify

Team Members

Ahmet Büyükberber – Developer – GitHub: AhmetBUYUKBERBER
Atakan Kaya – Developer – GitHub: Atakan-Kaya35
Burkay Tunçtürk – Maintainer – GitHub: Bruhkay
Melike Kara – Developer – GitHub: melik3kara
Mert Suci – Developer – GitHub: mertsuci

Description
We are developing a web-based application that enables researchers to conduct human-subject studies for comparing software artifacts such as source code, test cases, UML diagrams, and requirements documents. Our system provides a centralized and structured environment where researchers can manage studies, upload artifacts, and collect reliable evaluation data.

The motivation for this project comes from the growing need to evaluate software artifacts in a fair, systematic, and unbiased way through anonymity. With the increasing role of AI-assisted development tools, comparing human-generated and machine-generated artifacts has become a critical challenge. Researchers need to assess aspects like quality, readability, and usefulness, but current approaches are often fragmented, subjective, and inefficient. Our web application addresses these challenges by offering a systematic and user-friendly solution.

Our goal is to design and implement a platform where researchers can easily create and manage comparison tasks. When defining tasks, researchers will be able to assign weights to different questions for each evaluation category it contains, such as readability, correctness, or completeness (for example, a question covers certain aspects by a certain percentage, such as: readability 60%, correctness 35%, completeness 5%). This allows evaluations to be tailored to study objectives while ensuring meaningful results. Participants will then evaluate artifacts through annotations, ratings, and structured feedback. By maintaining anonymity and a consistent evaluation process, we aim to produce high-quality, unbiased data that can support impactful research.

The main problem our web app solves is the lack of a unified and extensible environment for conducting artifact comparison studies. Instead of relying on manual processes or scattered tools, researchers will have a single platform that integrates artifact management, participant competency assessment, and detailed comparison workflows. This integration saves time, improves data quality, and makes human-subject studies easier to organize and scale.

Our web application provides a unified platform for artifact evaluation studies with secure role-based access, allowing researchers, participants, admins, and reviewers to interact through tailored features. Researchers can upload and manage diverse artifacts such as source code, test cases, UML diagrams, and requirements documents, with metadata editing, tagging, and filtering. Participants first complete competency assessments through questionnaires and quizzes, either researcher-designed or AI-generated, ensuring tasks are matched to expertise. The core of the system is artifact comparison, where two or three artifacts can be viewed side by side with synchronized scrolling, highlighting, annotations, and weighted rating criteria such as readability or correctness, all conducted anonymously to minimize bias. Study dashboards support both researchers and participants: researchers can create and manage studies, monitor progress, analyze statistics, and export results, while participants can track their tasks, deadlines, and history. Integrated analysis tools such as complexity calculators and static analyzers provide additional metrics during evaluations, enriching comparisons. Finally, the system supports both simple local deployment and scalable hosted deployment, making it accessible, extensible, and practical for real-world research.

The key selling points of our system are its ease of use, structured design, extensibility for new artifact types, and cloud-ready deployment. In addition, the integration of AI for generating quiz questions and assisting evaluations, rich statistical dashboards for analyzing study outcomes, and anonymous evaluation mechanisms make the platform both powerful and innovative. What makes our project especially interesting is the combination of modern web technologies with real-world research workflows, creating a tool that is practical, reliable, and engaging for both researchers and participants.

Extra Feature

We propose a 5th stakeholder in the form of the “Project Manager”. This person will have a pool of researchers they are in charge of. They will be like what “Evaluator” s are to “Participant” s but to “Researcher” s.  They will have access to “Labour Quality and Quantity” metrics where each researcher will be evaluated on the amount and quality of work they are doing. If researchers are doing insightful and focused research.

An initial greeting mechanism will walk the user through the features of the app so they are familiar with the tools and how to use them. This way when any of the stakeholders meet our system they will know what features are provided and how they can access them. 

Researchers will have access to AI question generation and automatic quiz compilation from the existing question pool. This will take some of the load off of the researchers back and improve their efficiency while doing their research. 

