// srv/service.js

const cds = require('@sap/cds');

/**
 Helper function to format a JS Date to an ISO date string (YYYY-MM-DD)
 */
function toISODateString(date) {
    if (!date) return null;
    return date.toISOString().split('T')[0];
}

/**
 Helper function to synchronize a task with the external calendar.
 */
async function syncTaskToCalendar(task) {
    if (!task.dueDate) {
        console.log(`Task ${task.ID} has no due date. Skipping calendar sync.`);
        return;
    }

    console.log(`[Terminal 1] Attempting to sync task ${task.ID} to calendar...`);
    let calendarApi;
    try {
        calendarApi = await cds.connect.to('ExternalCalendarAPI');
    } catch (connectError) {
        console.error('Failed to connect to ExternalCalendarAPI destination.', connectError.message);
        return;
    }

    const eventPayload = {
        // --- FIX 1: Provide a default title ---
        subject: task.title || 'Task (No Title)',
        body: { contentType: "Text", content: task.description || "No description." },
        start: { dateTime: toISODateString(new Date(task.dueDate)), timeZone: "UTC" },
        end: { dateTime: toISODateString(new Date(task.dueDate)), timeZone: "UTC" }
    };

    try {
        const response = await calendarApi.post('/api/events', eventPayload);
        console.log(`Successfully synced Task ${task.ID} to calendar. Event ID: ${response.id}`);
    } catch (apiError) {
        console.error(`Error syncing Task ${task.ID} to calendar:`, apiError.message);
    }
}

module.exports = cds.service.impl(async function () {
    const { Projects, Tasks, Users, TaskAssignments } = this.entities; // <-- Add TaskAssignments

    function hasRole(roleName) {
        return cds.context && cds.context.user && cds.context.user.is(roleName);
    }

    function getCurrentUserEmail() {
        if (!cds.context || !cds.context.user || !cds.context.user.id) {
            return null;
        }
        return cds.context.user.id;
    }

    async function getCurrentUserDB_ID_from_email(email) {
        if (!email) return null;
        const user = await SELECT.one.from('my.projectmanagement.Users').columns('ID').where({ email: email });
        return user ? user.ID : null;
    }

    //Authorization for drafts

    this.before('CREATE', 'Projects.drafts', async (req) => {
        // This check should mirror the authorization for creating/modifying active Flights.
        console.log(req.user.is('ProjectManager'))
        if (!req.user.is('Admin' && 'ProjectManager')) {
            req.error(403, `User '${req.user.id}' is not authorized to create new Projects. Please contact your administrator.`);
        }
    });

    // this.before('CREATE', 'Tasks.drafts', async (req) => {
    //     // This check should mirror the authorization for creating/modifying active Flights.
    //     console.log(req.user.is('ProjectManager'))
    //     if (!req.user.is('Admin' && 'ProjectManager')) {
    //         req.error(403, `User '${req.user.id}' is not authorized to create new Tasks. Please contact your administrator.`);
    //     }
    // });

    // this.before('CREATE', 'TaskAssignments.drafts', async (req) => {
    //     // This check should mirror the authorization for creating/modifying active Flights.
    //     console.log(req.user.is('ProjectManager'))
    //     if (!req.user.is('Admin' && 'ProjectManager')) {
    //         req.error(403, `User '${req.user.id}' is not authorized to create new Task Assignments. Please contact your administrator.`);
    //     }
    // });

    
    this.before(['CREATE', 'UPDATE', 'EDIT', 'DELETE'], ['Projects', 'Tasks', 'TaskAssignments'], async (req) => {
        // Admins can do anything
        if (req.user.is('Admin' && 'ProjectManager')) {
            console.log(req.user)
            return;
        }

        // Block Team Members
        if (req.user.is('TeamMember')) {
        
            if (req.event === 'markAsInProgress' || req.event === 'markAsCompleted') {
                return; // Allow the request
            }
            
            req.error(403, 'Team Members have read-only access to this information.');
        }
    });

    this.before('READ', ['Projects', 'Tasks', 'TaskAssignments'], async (req) => {
        // Admins see everything
        if (req.user.is('Admin')) {
            return;
        }

        if (req.user.is('TeamMember')) {
            const userEmail = req.user.id;
            if (!userEmail) {
                req.error(403, 'Unauthorized');
                return;
            }

            // Get the list of Task IDs this user is assigned to
            const assignedTaskIDs = await SELECT.distinct.from('my.projectmanagement.TaskAssignments as TA') // <-- Query the DB table directly
                .join('my.projectmanagement.Users as Users') 
                .on('TA.user_ID = Users.ID') // <-- Use alias TA
                .columns('TA.task_ID') // <-- Use alias TA
                .where({ 'Users.email': userEmail });
            
            const allowedTaskIDs = assignedTaskIDs.map(t => t.task_ID);

            // --- 1. Restrict Projects ---
            if (req.target.name === 'TaskService.Projects') {
                // Find all Project IDs that contain the tasks this user is assigned to
                const allowedProjectIDs = await SELECT.distinct.from(Tasks)
                    .columns('project_ID')
                    .where({ ID: { in: allowedTaskIDs } });
                
                //This line coverts array of objects into a simpler array of strings (UUIDs)
                const allowedIDs = allowedProjectIDs.map(p => p.project_ID);

                if (allowedIDs.length === 0) {
                    req.error(403, 'You are not assigned to any projects.');
                }
                
                // Add a WHERE clause to the incoming query
                req.query.where({ ID: { in: allowedIDs } });
            }

            // --- 2. Restrict Tasks ---
            if (req.target.name === 'TaskService.Tasks') {
                if (allowedTaskIDs.length === 0) {
                    req.error(403, 'You are not assigned to any tasks.');
                }
                
                // Add a WHERE clause to the incoming query
                req.query.where({ ID: { in: allowedTaskIDs } });
            }

            // --- 3. Restrict TaskAssignments ---
            if (req.target.name === 'TaskService.TaskAssignments') {
                const userID = await getCurrentUserDB_ID_from_email(userEmail);
                if (!userID) {
                    req.error(404, 'User not found.');
                }
                
                // Add a WHERE clause to only show their own assignments
                req.query.where({ user_ID: userID });
            }
        }
    });

    // --- 1. 'markAsInProgress' Action (Corrected Transaction) ---
    this.on('markAsInProgress', Tasks, async (req) => {
        const taskID = req.params[1].ID; 
        const tx = cds.transaction(req);

        try {
            console.log(`[ACTION] 'markAsInProgress' triggered for task ID: ${taskID}`);

            // 1. Read the task
            const task = await tx.read(Tasks, taskID); 
            if (!task) {
                console.error("[ACTION] FAILED: Task not found.");
                req.error(404, 'Task not found.');
                return;
            }
            console.log(`[ACTION] Task found. Current status: ${task.status}`);
            if (task.status === 'InProgress') {
                req.warn(400, 'Task is already In Progress.');
                return task;
            }

            // 2. Update the Task status
            await tx.update(Tasks, taskID).set({ status: 'InProgress' });
            
            // 3. Create the log entry
            await tx.create('my.projectmanagement.TaskStatusLog').entries({
                task_ID   : taskID,
                taskTitle : task.title,
                changedBy : req.user.id,
                changedAt : new Date().toISOString(),
                status    : 'InProgress'
            });

            // 4. Read the updated task data *before* committing
            const updatedTask = await tx.read(Tasks, taskID);

            // 5. Commit the transaction
            await tx.commit(); 
            
            console.log("[ACTION] Commit successful.");
            return updatedTask; // 6. Return the data you already fetched

        } catch (error) {
            await tx.rollback();
            console.error("Error in 'markAsInProgress':", error);
            req.error(500, `Failed to update task: ${error.message}`);
        }
    });

    // --- 2. 'markAsCompleted' Action (Corrected Transaction) ---
    this.on('markAsCompleted', Tasks, async (req) => {
        const taskID = req.params[1].ID; 
        const tx = cds.transaction(req);

        try {
            console.log(`[ACTION] 'markAsCompleted' triggered for task ID: ${taskID}`);

            const task = await tx.read(Tasks, taskID);
            if (!task) {
                console.error("[ACTION] FAILED: Task not found.");
                req.error(404, 'Task not found.');
                return;
            }
            console.log(`[ACTION] Task found. Current status: ${task.status}`);
            if (task.status === 'Completed') {
                req.warn(400, 'Task is already Completed.');
                return task;
            }

            const completedTime = new Date().toISOString();
            await tx.update(Tasks, taskID).set({
                status: 'Completed',
                completedAt: completedTime
            });

            await tx.create('my.projectmanagement.TaskStatusLog').entries({
                task_ID   : taskID,
                taskTitle : task.title,
                changedBy : req.user.id,
                changedAt : completedTime,
                status    : 'Completed'
            });

            
            const updatedTask = await tx.read(Tasks, taskID);
            
            await tx.commit(); 

            console.log("[ACTION] Commit successful.");
            return updatedTask; 

        } catch (error) {
            await tx.rollback();
            console.error("Error in 'markAsCompleted':", error);
            req.error(500, `Failed to update task: ${error.message}`);
        }
    });

    /**
     * Prevent duplicate user assignments for the same task.
     * This fires when a user is selected in the 'Assigned Users' table.
     */
    this.before('UPDATE', 'TaskAssignments.drafts', async (req) => {
        console.log("--- DEBUG: before('UPDATE', 'TaskAssignments.drafts') ---");

        const { user_ID } = req.data;
        if (!user_ID) {
            console.log("... user_ID not in patch, skipping check.");
            return; 
        }

        if (!req.params || !req.params[1] || !req.params[2]) {
            console.log("... could not get IDs from req.params. Skipping.");
            return; 
        }
        
        const taskID = req.params[1].ID;       // The Task ID
        const rowID = req.params[2].ID;        // The TaskAssignments row ID

        console.log(`... checking for user ${user_ID} on task ${taskID} (row ${rowID})`);

        // Query 'req.target' (which is 'TaskAssignments.drafts')
        // to find *other* draft rows.
        const existingAssignment = await SELECT.one.from(req.target) 
            .where({
                task_ID: taskID,       
                user_ID: user_ID,      
                ID: { '!=': rowID }   
            });

        if (existingAssignment) {
            console.log("... Duplicate found! Rejecting.");
            req.error(400, 'This user is already assigned to this task.');
        } else {
            console.log("... No duplicate found. Allowing update.");
        }
    });

    // --- 1. HANDLER FOR "CREATE" ---
    /**
     * Runs AFTER a NEW project is created (from the List Report).
     */
    this.after('CREATE', Projects, async (data, req) => {
        console.log("Inside after('CREATE', Projects). NEW Project was SAVED.");

        // 'data' is the newly created Project, including its tasks
        if (!data.tasks || data.tasks.length === 0) {
            console.log('No tasks found in new project. Skipping sync.');
            return;
        }

        for (const task of data.tasks) {
            if (task.dueDate) {
                console.log(`NEW task ${task.ID} in new project. Syncing to calendar...`);
                await syncTaskToCalendar(task);
            }
        }
    });

    this.before('UPDATE', Projects, async (req) => {
        
        console.log("Inside Update block.");
        console.log("Inside before('draftActivate', Projects). User clicked SAVE on EXISTING project.");
        
        const { ID } = req.data; 
        const originalTaskDueDates = new Map();

        try {
            // We select from 'Tasks' directly to avoid the virtual element error
            const originalTasks = await cds.db.run(
                SELECT.from('my_projectmanagement_Tasks')
                       .where({ project_ID: ID }) 
                       .columns('ID', 'dueDate')
            );

            if (originalTasks && originalTasks.length > 0) {
                for (const task of originalTasks) {
                    originalTaskDueDates.set(task.ID, task.dueDate);
                }
            }
        } catch (error) {
            console.warn('Could not read original project/tasks for due date comparison.', error.message);
        }
        
        req._originalTaskDueDates = originalTaskDueDates;
    });

    // --- HANDLER 3, Part B: Catches when a task is ADDED/UPDATED on an EXISTING project ---
    this.after('UPDATE', Projects, async (data, req) =>{

        console.log("Inside after('UPDATE', Projects). EXISTING Project was SAVED.");

        const { ID } = req.data;
        // Re-read the full project draft to get the final list of tasks
        const draftProject = await SELECT.one.from(req.target) // 'req.target' gets the draft
            .where({ ID: ID })
            .columns(p => { p.tasks('*'); });
            
        if (!draftProject || !draftProject.tasks || draftProject.tasks.length === 0) {
            console.log('No tasks found in saved project draft. Skipping sync.');
            return;
        }

        const originalTaskDueDates = req._originalTaskDueDates;

        for (const task of draftProject.tasks) {
            const newDueDate = task.dueDate;
            const oldDueDate = originalTaskDueDates.get(task.ID);
            const isNew = (oldDueDate === undefined); 
            
            // We now check for BOTH new tasks and updated tasks
            
            if (isNew && newDueDate) {
                console.log(`NEW task ${task.ID} in existing project. Syncing to calendar...`);
                await syncTaskToCalendar(task);
            } else if (!isNew && newDueDate !== oldDueDate) {
                
                console.log(`UPDATED task ${task.ID}. Due date changed. Syncing to calendar...`);
                await syncTaskToCalendar(task);
            } else {
                console.log(`Task ${task.ID}: No due date change. Skipping sync.`);
            }
        }
    });

    
    this.after('READ', Tasks, async (tasks, req) => {

        const tasksArray = Array.isArray(tasks) ? tasks : [tasks];
        if (tasksArray.length === 0) {
            return; 
        }

        console.log("Inside the before block");

        // 1. Get all task IDs from the results
        const taskIds = tasksArray.map(task => task.ID);

        // 2. Run ONE database query to get the counts for all those tasks
        const counts = await SELECT.from(TaskAssignments)
            .columns('task_ID', 'count(*) as count')
            .where({ task_ID: { in: taskIds } })
            .groupBy('task_ID');

        // 3. Create a Map for easy lookup (TaskID -> count)
        const countMap = new Map();
        for (const row of counts) {
            countMap.set(row.task_ID, row.count);
        }

        // 4. Attach the 'userCount' to each task in the results
        for (const task of tasksArray) {
            task.userCount = countMap.get(task.ID) || 0;
        }
    });

    // Debugging block //
    this.before('*', (req) => {
        console.log('--- Auth Debug ---');
        console.log(`REQ_USER_ID: ${req.user.id}`);
        console.log(`REQ_USER_IS_AUTHENTICATED: ${req.user.isAuthenticated}`);
        console.log(`REQ_USER_ROLES:`, req.user.roles);
        console.log(`REQ_USER_IS_ADMIN: ${req.user.is('Admin')}`);
        console.log(`REQ_USER_IS_FLIGHTOPS: ${req.user.is('FlightOperations')}`);
        console.log(`ACTION_OR_ENTITY: ${req.event} ${req.entity}`);
        console.log('--- End Auth Debug ---');
    });

});