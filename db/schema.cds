// db/schema.cds

using { cuid, managed } from '@sap/cds/common';

namespace my.projectmanagement;


entity Users : cuid, managed {
  email       : String(255) @mandatory @unique;
  firstName   : String(100);
  lastName    : String(100);
}

entity Projects : cuid, managed {
  name        : String(255) @mandatory;
  description : String(1000);
  startDate   : Date;
  endDate     : Date;
  status      : String enum {
    New = 'New';          
    Active = 'Active';    
    OnHold = 'OnHold';    
    Completed = 'Completed'; 
  } default 'New';
  // 1:N relationship: A User can be the manager of many Projects,
  // but each Project has only one Manager.
  manager     : Association to Users;
  
  tasks       : Composition of many Tasks on tasks.project = $self;
}

entity TaskStatusLog : cuid, managed {
  task      : Association to Tasks;
  taskTitle : String(255);
  changedBy : String(255);
  changedAt : Timestamp;
  status    : String enum { // Use the same enum as Tasks
      Open = 'Open';
      InProgress = 'InProgress';
      Completed = 'Completed';
      Overdue = 'Overdue';
  };
}

entity TaskAssignments : cuid, managed {
  task        : Association to Tasks;  // The task being assigned
  user        : Association to Users;  // The user assigned to the task
}

entity Tasks : cuid, managed {
  title       : String(255) @mandatory;
  description : String(1000);
  dueDate     : Date;
 priority : String enum {
    Low = 'Low';
    Medium = 'Medium';
    High = 'High';
  } default 'Medium';
  status : String enum {
    Open = 'Open';        
    InProgress = 'InProgress'; 
    Completed = 'Completed';  
    Overdue = 'Overdue';  
  } default 'Open';
  // 1:N relationship: A Project can have many Tasks,
  // but each Task belongs to only one Project.
  project     : Association to Projects;

  assignedUsers : Composition of many TaskAssignments on assignedUsers.task = $self;

  completedAt : Timestamp; 
}